/**
 * Stark Voice Biometrics Engine v2 — MAX POWER Speaker Verification
 *
 * Pure Web Audio + High-Resolution Local DSP (100% on-device):
 * - 1024-point Hann-windowed Radix-2 FFT with DC removal & pre-emphasis
 * - 32-band Mel-spaced log-energy vocal filterbank (75 Hz - 4800 Hz)
 * - 16-coefficient liftered DCT MFCC vector (c1..c16, loudness-invariant vocal tract signature)
 * - 3-band formant energy ratio (chest/bass, mid-vocal, presence)
 * - Deep-range pitch F0 estimator (65 Hz - 380 Hz, accurate even at 48 kHz)
 * - Quality-weighted voiced-frame scoring + Multi-Prototype Sub-Template matching
 * - Online self-learning adaptation + 70%–100% default match zone
 */

export type VoiceLockSensitivity = 'relaxed' | 'balanced' | 'strict';

export interface VoiceFrameFeatures {
  mfcc: number[]; // length 16 (c1..c16, liftered)
  bandRatios: [number, number, number]; // bass(80-350), mid(350-1300), presence(1300-3600)
  pitchHz: number | null; // fundamental frequency if voiced
  spectralCentroidHz: number;
  voiceQuality: number; // 0.25..1.0 weight (voiced vowels score highest)
  rms: number;
}

export interface OwnerVoiceProfile {
  version: number; // 1 = legacy 12-MFCC, 2 = Max-Power 16-MFCC + multi-template
  ownerName: string;
  enrolledAt: string;
  sampleCount: number;
  mfccMean: number[];
  mfccStd: number[];
  subTemplates?: number[][]; // Up to 6 distinct vocal prototypes for max recognition power
  bandRatioMean?: [number, number, number];
  meanPitchHz: number;
  pitchStdHz: number;
  meanCentroidHz: number;
  centroidStdHz: number;
  enabled: boolean;
  sensitivity: VoiceLockSensitivity;
  minMatchPct: number; // Default 70 => 70%–100% accepted
  boostCount?: number;
}

export interface VoiceVerificationResult {
  authorized: boolean;
  score: number; // 0..1
  scorePct: number; // 0..100
  threshold: number; // 0..1
  minMatchPct: number; // e.g. 70
  voicedFrames: number;
  reason: string;
}

const STORAGE_KEY = 'jarvis_owner_voiceprint_v1';
const FFT_SIZE = 1024;
const NUM_MEL_BANDS = 32;
const NUM_MFCC = 16;
const LIFTER_L = 22;
const MAX_SUB_TEMPLATES = 6;

export const DEFAULT_MIN_MATCH_PCT = 70;

export const SENSITIVITY_THRESHOLDS: Record<VoiceLockSensitivity, number> = {
  relaxed: 0.65,
  balanced: 0.7, // Default: 70% – 100% Match Zone
  strict: 0.78,
};

export const ENROLLMENT_PHRASES: string[] = [
  'Hello Jarvis, main Ahad bol raha hoon, system unlock karo',
  'Jarvis, Lightning Gold HUD lagao aur Connected Apps dikhao',
  'Sirf meri awaz pehchano aur mera hi command poora karo',
];

function hzToMel(hz: number): number {
  return 2595 * Math.log10(1 + hz / 700);
}

function melToHz(mel: number): number {
  return 700 * (Math.pow(10, mel / 2595) - 1);
}

// Precompute Hann window for 1024 samples
const HANN_WINDOW = new Float32Array(FFT_SIZE);
for (let i = 0; i < FFT_SIZE; i++) {
  HANN_WINDOW[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
}

// Precompute liftered DCT-II matrix for MFCC c1..c16 from 32 Mel bands
const DCT_MATRIX: Float32Array[] = [];
const LIFTER_WEIGHTS = new Float32Array(NUM_MFCC);
for (let k = 1; k <= NUM_MFCC; k++) {
  const lifter = 1 + (LIFTER_L / 2) * Math.sin((Math.PI * k) / LIFTER_L);
  LIFTER_WEIGHTS[k - 1] = lifter / (1 + LIFTER_L / 2); // normalized ~0.1..1.0
  const row = new Float32Array(NUM_MEL_BANDS);
  const scale = Math.sqrt(2 / NUM_MEL_BANDS) * (0.65 + 0.35 * LIFTER_WEIGHTS[k - 1]);
  for (let n = 0; n < NUM_MEL_BANDS; n++) {
    row[n] = scale * Math.cos((Math.PI * k * (n + 0.5)) / NUM_MEL_BANDS);
  }
  DCT_MATRIX.push(row);
}

// Cache Mel filterbanks by sampleRate
const melBankCache = new Map<number, Float32Array[]>();

function getMelFilterbank(sampleRate: number): Float32Array[] {
  const roundedRate = Math.round(sampleRate);
  const cached = melBankCache.get(roundedRate);
  if (cached) return cached;

  const numBins = FFT_SIZE / 2 + 1;
  const minHz = 75;
  const maxHz = Math.min(4800, roundedRate * 0.46);
  const minMel = hzToMel(minHz);
  const maxMel = hzToMel(maxHz);

  const melPoints = new Float32Array(NUM_MEL_BANDS + 2);
  for (let i = 0; i < NUM_MEL_BANDS + 2; i++) {
    melPoints[i] = minMel + ((maxMel - minMel) * i) / (NUM_MEL_BANDS + 1);
  }

  const binPoints = new Int32Array(NUM_MEL_BANDS + 2);
  for (let i = 0; i < NUM_MEL_BANDS + 2; i++) {
    const hz = melToHz(melPoints[i]);
    binPoints[i] = Math.max(1, Math.min(numBins - 1, Math.floor(((FFT_SIZE + 1) * hz) / roundedRate)));
  }

  const filters: Float32Array[] = [];
  for (let m = 1; m <= NUM_MEL_BANDS; m++) {
    const filter = new Float32Array(numBins);
    const left = binPoints[m - 1];
    const center = Math.max(left + 1, binPoints[m]);
    const right = Math.max(center + 1, binPoints[m + 1]);

    for (let k = left; k < center && k < numBins; k++) {
      filter[k] = (k - left) / (center - left);
    }
    for (let k = center; k <= right && k < numBins; k++) {
      filter[k] = (right - k) / Math.max(1, right - center);
    }
    filters.push(filter);
  }

  melBankCache.set(roundedRate, filters);
  return filters;
}

/**
 * Fast in-place Radix-2 Cooley-Tukey FFT on power-of-2 arrays (1024 samples).
 */
function fftRadix2(re: Float32Array, im: Float32Array): void {
  const n = re.length;

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);

    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j];
        const uIm = im[i + j];
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm;
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe;

        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;

        const nextWRe = wRe * wlenRe - wIm * wlenIm;
        wIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nextWRe;
      }
    }
  }
}

/**
 * Deep-range fundamental vocal pitch F0 (65 Hz - 380 Hz) via normalized autocorrelation.
 * Supports up to 2048 samples so even 48 kHz deep male voices are measured accurately.
 */
function estimatePitchAndHarmonicity(
  samples: Float32Array,
  sampleRate: number
): { pitchHz: number | null; harmonicity: number } {
  const len = Math.min(samples.length, 2048);
  if (len < 384) return { pitchHz: null, harmonicity: 0 };

  // Downsample by 2 for high sample rates (>= 32 kHz) to double speed while preserving F0 accuracy
  const step = sampleRate >= 32000 ? 2 : 1;
  const effRate = sampleRate / step;
  const effLen = Math.floor(len / step);

  let mean = 0;
  for (let i = 0; i < effLen; i++) mean += samples[i * step];
  mean /= effLen;

  const centered = new Float32Array(effLen);
  let energy = 0;
  for (let i = 0; i < effLen; i++) {
    const v = samples[i * step] - mean;
    centered[i] = v;
    energy += v * v;
  }
  if (energy < 1e-6) return { pitchHz: null, harmonicity: 0 };

  const minLag = Math.max(8, Math.floor(effRate / 380));
  const maxLag = Math.min(Math.floor(effLen * 0.52), Math.floor(effRate / 65));
  if (maxLag <= minLag) return { pitchHz: null, harmonicity: 0 };

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let num = 0;
    let denA = 0;
    let denB = 0;
    const limit = effLen - lag;
    for (let i = 0; i < limit; i++) {
      const a = centered[i];
      const b = centered[i + lag];
      num += a * b;
      denA += a * a;
      denB += b * b;
    }
    const denom = Math.sqrt(denA * denB);
    if (denom > 1e-7) {
      const corr = num / denom;
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
  }

  if (bestLag > 0 && bestCorr >= 0.44) {
    return { pitchHz: effRate / bestLag, harmonicity: bestCorr };
  }
  return { pitchHz: null, harmonicity: bestCorr };
}

/**
 * Extracts high-resolution acoustic voiceprint features from a PCM Float32Array chunk.
 * Automatically filters out silent, non-vocal, or pure high-frequency hiss frames.
 */
export function extractVoiceFrame(
  samples: Float32Array,
  sampleRate: number,
  minRms = 0.014
): VoiceFrameFeatures | null {
  if (samples.length < FFT_SIZE) return null;

  // Remove DC offset and measure RMS + zero-crossing rate
  let mean = 0;
  for (let i = 0; i < samples.length; i++) mean += samples[i];
  mean /= samples.length;

  let sumSq = 0;
  let zeroCrossings = 0;
  let prevSample = samples[0] - mean;
  for (let i = 0; i < samples.length; i++) {
    const cur = samples[i] - mean;
    sumSq += cur * cur;
    if ((cur >= 0 && prevSample < 0) || (cur < 0 && prevSample >= 0)) {
      zeroCrossings++;
    }
    prevSample = cur;
  }

  const rms = Math.sqrt(sumSq / samples.length);
  if (rms < minRms) return null;

  const zcr = zeroCrossings / samples.length;
  // Pure white noise / sharp clicks / sibilant hiss have very high ZCR (> 0.34)
  if (zcr > 0.36) return null;

  // Centered 1024-sample Hann window with pre-emphasis (boosts vocal formants F1-F4)
  const start = Math.max(0, Math.floor((samples.length - FFT_SIZE) / 2));
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);

  let prev = samples[start] - mean;
  for (let i = 0; i < FFT_SIZE; i++) {
    const cur = samples[start + i] - mean;
    const preEmph = cur - 0.96 * prev;
    prev = cur;
    re[i] = preEmph * HANN_WINDOW[i];
    im[i] = 0;
  }

  fftRadix2(re, im);

  const numBins = FFT_SIZE / 2 + 1;
  const powerSpectrum = new Float32Array(numBins);
  let totalMag = 0;
  let weightedFreqSum = 0;
  let bassEnergy = 0;
  let midEnergy = 0;
  let presenceEnergy = 0;
  const hzPerBin = sampleRate / FFT_SIZE;

  for (let k = 0; k < numBins; k++) {
    const pwr = re[k] * re[k] + im[k] * im[k];
    powerSpectrum[k] = pwr;
    const freq = k * hzPerBin;
    if (freq >= 75 && freq <= 4800) {
      const mag = Math.sqrt(pwr);
      totalMag += mag;
      weightedFreqSum += mag * freq;

      if (freq >= 80 && freq < 350) bassEnergy += mag;
      else if (freq >= 350 && freq < 1300) midEnergy += mag;
      else if (freq >= 1300 && freq <= 3600) presenceEnergy += mag;
    }
  }

  if (totalMag < 1e-6) return null;
  const spectralCentroidHz = weightedFreqSum / totalMag;

  const bandTotal = bassEnergy + midEnergy + presenceEnergy + 1e-8;
  const bandRatios: [number, number, number] = [
    bassEnergy / bandTotal,
    midEnergy / bandTotal,
    presenceEnergy / bandTotal,
  ];

  // 32-band Mel log energies + frame mean/variance normalization (loudness & mic-gain invariant!)
  const melFilters = getMelFilterbank(sampleRate);
  const logMel = new Float32Array(NUM_MEL_BANDS);
  let meanLogMel = 0;

  for (let m = 0; m < NUM_MEL_BANDS; m++) {
    const filter = melFilters[m];
    let bandEnergy = 1e-10;
    for (let k = 1; k < numBins; k++) {
      if (filter[k] > 0) {
        bandEnergy += powerSpectrum[k] * filter[k];
      }
    }
    const logVal = Math.log(bandEnergy);
    logMel[m] = logVal;
    meanLogMel += logVal;
  }
  meanLogMel /= NUM_MEL_BANDS;
  for (let m = 0; m < NUM_MEL_BANDS; m++) {
    logMel[m] -= meanLogMel;
  }

  // 16-coefficient liftered DCT (MFCC c1..c16)
  const mfcc: number[] = new Array(NUM_MFCC);
  for (let c = 0; c < NUM_MFCC; c++) {
    const row = DCT_MATRIX[c];
    let sum = 0;
    for (let m = 0; m < NUM_MEL_BANDS; m++) {
      sum += row[m] * logMel[m];
    }
    mfcc[c] = sum;
  }

  const { pitchHz, harmonicity } = estimatePitchAndHarmonicity(samples, sampleRate);

  // Voice quality weight: voiced harmonic vowels carry the strongest speaker identity
  const vocalBandRatio = bandRatios[0] + bandRatios[1];
  const zcrBonus = Math.max(0, 1 - zcr * 3.2);
  const harmonicBonus = pitchHz ? Math.min(1, harmonicity) : Math.max(0.2, harmonicity * 0.7);
  const voiceQuality = Math.max(
    0.25,
    Math.min(1, 0.45 * harmonicBonus + 0.35 * vocalBandRatio + 0.2 * zcrBonus)
  );

  return {
    mfcc,
    bandRatios,
    pitchHz,
    spectralCentroidHz,
    voiceQuality,
    rms,
  };
}

/**
 * Extracts overlapping high-resolution voiced frames from a PCM buffer (e.g. 2048 samples).
 * Uses 50% overlap (hop = 512) to capture 2x denser vocal evidence.
 */
export function extractVoiceFramesFromBuffer(
  samples: Float32Array,
  sampleRate: number,
  minRms = 0.014
): VoiceFrameFeatures[] {
  const frames: VoiceFrameFeatures[] = [];
  if (samples.length < FFT_SIZE) return frames;

  const hop = FFT_SIZE / 2; // 512-sample overlap hop
  for (let offset = 0; offset + FFT_SIZE <= samples.length; offset += hop) {
    const slice = samples.subarray(offset, Math.min(samples.length, offset + 2048));
    const frame = extractVoiceFrame(slice, sampleRate, minRms);
    if (frame) {
      frames.push(frame);
    }
  }
  return frames;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA * normB);
  if (denom < 1e-8) return 0;
  return dot / denom;
}

/**
 * Extracts up to MAX_SUB_TEMPLATES distinct vocal prototypes from enrollment frames
 * using quality-weighted K-means-like prototype clustering.
 */
function buildSubTemplates(frames: VoiceFrameFeatures[], dims: number): number[][] {
  if (frames.length === 0) return [];
  const k = Math.min(MAX_SUB_TEMPLATES, Math.max(2, Math.floor(frames.length / 8)));
  const sortedByQuality = [...frames].sort((a, b) => b.voiceQuality - a.voiceQuality);
  const topPool = sortedByQuality.slice(0, Math.min(sortedByQuality.length, 160));

  // Deterministic spread initialization across time/quality
  const centroids: number[][] = [];
  for (let c = 0; c < k; c++) {
    const idx = Math.floor((c * topPool.length) / k);
    centroids.push(topPool[idx].mfcc.slice(0, dims));
  }

  // 4 fast refinement passes
  for (let iter = 0; iter < 4; iter++) {
    const sums = centroids.map(() => new Array(dims).fill(0));
    const weights = new Array(k).fill(0);

    for (const f of topPool) {
      let bestIdx = 0;
      let bestSim = -2;
      for (let c = 0; c < k; c++) {
        const sim = cosineSimilarity(f.mfcc, centroids[c]);
        if (sim > bestSim) {
          bestSim = sim;
          bestIdx = c;
        }
      }
      const w = f.voiceQuality;
      weights[bestIdx] += w;
      for (let d = 0; d < dims; d++) {
        sums[bestIdx][d] += f.mfcc[d] * w;
      }
    }

    for (let c = 0; c < k; c++) {
      if (weights[c] > 0.01) {
        for (let d = 0; d < dims; d++) {
          centroids[c][d] = sums[c][d] / weights[c];
        }
      }
    }
  }

  return centroids;
}

/**
 * Builds an enrolled MAX-POWER v2 OwnerVoiceProfile from collected voiced frames.
 */
export function buildOwnerVoiceProfile(
  frames: VoiceFrameFeatures[],
  ownerName = 'Ahad',
  sensitivity: VoiceLockSensitivity = 'balanced',
  minMatchPct = DEFAULT_MIN_MATCH_PCT
): OwnerVoiceProfile {
  if (frames.length < 6) {
    throw new Error('Not enough clear voice audio captured. Please speak clearly closer to the mic.');
  }

  // Prefer higher-quality voiced frames while keeping rich natural variety
  const sorted = [...frames].sort((a, b) => b.voiceQuality - a.voiceQuality);
  const usable = sorted.length > 24 ? sorted.slice(0, Math.ceil(sorted.length * 0.85)) : sorted;

  const mfccMean = new Array(NUM_MFCC).fill(0);
  const mfccStd = new Array(NUM_MFCC).fill(0);
  let totalWeight = 0;

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let centroidSum = 0;

  for (const f of usable) {
    const w = f.voiceQuality;
    totalWeight += w;
    for (let i = 0; i < NUM_MFCC; i++) {
      mfccMean[i] += f.mfcc[i] * w;
    }
    b0 += f.bandRatios[0] * w;
    b1 += f.bandRatios[1] * w;
    b2 += f.bandRatios[2] * w;
    centroidSum += f.spectralCentroidHz * w;
  }

  for (let i = 0; i < NUM_MFCC; i++) {
    mfccMean[i] /= totalWeight;
  }

  const bandRatioMean: [number, number, number] = [
    b0 / totalWeight,
    b1 / totalWeight,
    b2 / totalWeight,
  ];
  const meanCentroidHz = centroidSum / totalWeight;

  let centroidVar = 0;
  for (const f of usable) {
    const w = f.voiceQuality;
    for (let i = 0; i < NUM_MFCC; i++) {
      const diff = f.mfcc[i] - mfccMean[i];
      mfccStd[i] += w * diff * diff;
    }
    const cDiff = f.spectralCentroidHz - meanCentroidHz;
    centroidVar += w * cDiff * cDiff;
  }

  for (let i = 0; i < NUM_MFCC; i++) {
    mfccStd[i] = Math.max(0.65, Math.sqrt(mfccStd[i] / totalWeight));
  }
  const centroidStdHz = Math.max(280, Math.sqrt(centroidVar / totalWeight));

  const pitches = usable.map((f) => f.pitchHz).filter((p): p is number => p !== null);
  let meanPitchHz = 135;
  let pitchStdHz = 30;

  if (pitches.length >= 3) {
    const sortedPitch = [...pitches].sort((a, b) => a - b);
    const trim = Math.floor(sortedPitch.length * 0.1);
    const trimmed = sortedPitch.slice(trim, Math.max(trim + 1, sortedPitch.length - trim));
    meanPitchHz = trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
    const pVar =
      trimmed.reduce((acc, val) => acc + (val - meanPitchHz) * (val - meanPitchHz), 0) /
      trimmed.length;
    pitchStdHz = Math.max(24, Math.min(60, Math.sqrt(pVar)));
  }

  const subTemplates = buildSubTemplates(usable, NUM_MFCC);

  return {
    version: 2,
    ownerName,
    enrolledAt: new Date().toISOString(),
    sampleCount: usable.length,
    mfccMean,
    mfccStd,
    subTemplates,
    bandRatioMean,
    meanPitchHz: Math.round(meanPitchHz),
    pitchStdHz: Math.round(pitchStdHz),
    meanCentroidHz: Math.round(meanCentroidHz),
    centroidStdHz: Math.round(centroidStdHz),
    enabled: true,
    sensitivity,
    minMatchPct: Math.max(60, Math.min(90, Math.round(minMatchPct))),
    boostCount: 0,
  };
}

/**
 * Verifies a batch of live voiced frames against the enrolled owner voiceprint.
 * Uses quality-weighted MFCC + Multi-Template prototype matching + Formant + Pitch scoring.
 * Default threshold is 70% (70%–100% authorized).
 */
export function scoreFramesAgainstProfile(
  frames: VoiceFrameFeatures[],
  profile: OwnerVoiceProfile,
  thresholdOverride?: number
): VoiceVerificationResult {
  const profileThreshold =
    typeof profile.minMatchPct === 'number'
      ? Math.max(0.6, Math.min(0.92, profile.minMatchPct / 100))
      : SENSITIVITY_THRESHOLDS[profile.sensitivity] ?? 0.7;
  const threshold = thresholdOverride ?? profileThreshold;
  const minMatchPct = Math.round(threshold * 100);

  if (frames.length === 0) {
    return {
      authorized: false,
      score: 0,
      scorePct: 0,
      threshold,
      minMatchPct,
      voicedFrames: 0,
      reason: 'No voiced speech captured',
    };
  }

  const dims = Math.min(NUM_MFCC, profile.mfccMean.length);

  // Use top quality-weighted frames so clean vowels dominate over background noise
  const ordered =
    frames.length > 6
      ? [...frames].sort((a, b) => b.voiceQuality - a.voiceQuality).slice(0, Math.ceil(frames.length * 0.8))
      : frames;

  const liveMfcc = new Array(dims).fill(0);
  let totalWeight = 0;
  let liveCentroid = 0;
  let liveB0 = 0;
  let liveB1 = 0;
  let liveB2 = 0;

  for (const f of ordered) {
    const w = f.voiceQuality;
    totalWeight += w;
    for (let i = 0; i < dims; i++) {
      liveMfcc[i] += f.mfcc[i] * w;
    }
    liveCentroid += f.spectralCentroidHz * w;
    liveB0 += f.bandRatios[0] * w;
    liveB1 += f.bandRatios[1] * w;
    liveB2 += f.bandRatios[2] * w;
  }

  for (let i = 0; i < dims; i++) {
    liveMfcc[i] /= totalWeight;
  }
  liveCentroid /= totalWeight;
  const liveBands: [number, number, number] = [
    liveB0 / totalWeight,
    liveB1 / totalWeight,
    liveB2 / totalWeight,
  ];

  // 1. Global vocal-tract cosine similarity (-1..1 -> 0..1)
  const rawCosMean = cosineSimilarity(liveMfcc, profile.mfccMean);
  const cosMeanScore = Math.max(0, Math.min(1, (rawCosMean + 1) / 2));

  // 2. Multi-Prototype Sub-Template similarity (MAX POWER: handles soft/loud/fast variations!)
  let templateScore = cosMeanScore;
  if (profile.subTemplates && profile.subTemplates.length > 0) {
    // Score average of top-2 matching owner vocal prototypes for live utterance + per-frame best matches
    const protoScores = profile.subTemplates
      .map((tpl) => Math.max(0, Math.min(1, (cosineSimilarity(liveMfcc, tpl) + 1) / 2)))
      .sort((a, b) => b - a);
    const bestUtteranceProto =
      protoScores.length >= 2 ? 0.65 * protoScores[0] + 0.35 * protoScores[1] : protoScores[0];

    let frameBestSum = 0;
    let frameBestW = 0;
    for (const f of ordered) {
      let best = 0;
      for (const tpl of profile.subTemplates) {
        const s = Math.max(0, Math.min(1, (cosineSimilarity(f.mfcc, tpl) + 1) / 2));
        if (s > best) best = s;
      }
      frameBestSum += best * f.voiceQuality;
      frameBestW += f.voiceQuality;
    }
    const frameProtoAvg = frameBestW > 0 ? frameBestSum / frameBestW : bestUtteranceProto;
    templateScore = Math.max(cosMeanScore, 0.6 * bestUtteranceProto + 0.4 * frameProtoAvg);
  }

  // 3. Variance-normalized Gaussian distance on MFCC
  let normDistSq = 0;
  for (let i = 0; i < dims; i++) {
    const z = (liveMfcc[i] - profile.mfccMean[i]) / Math.max(0.7, profile.mfccStd[i] * 1.15);
    normDistSq += z * z;
  }
  const rmsZ = Math.sqrt(normDistSq / dims);
  const gaussianScore = Math.exp(-0.22 * rmsZ * rmsZ);

  // 4. Formant 3-band energy balance proximity (chest vs mid vs presence)
  let formantScore = 0.85;
  if (profile.bandRatioMean) {
    const d0 = liveBands[0] - profile.bandRatioMean[0];
    const d1 = liveBands[1] - profile.bandRatioMean[1];
    const d2 = liveBands[2] - profile.bandRatioMean[2];
    const bandDist = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
    formantScore = Math.exp(-3.2 * bandDist * bandDist);
  }

  // 5. Spectral centroid proximity
  const centroidZ =
    Math.abs(liveCentroid - profile.meanCentroidHz) / Math.max(360, profile.centroidStdHz * 1.6);
  const centroidScore = Math.exp(-0.3 * centroidZ * centroidZ);

  // 6. Fundamental pitch (F0) proximity
  const livePitches = ordered.map((f) => f.pitchHz).filter((p): p is number => p !== null);
  let finalScore: number;

  if (livePitches.length >= 2) {
    const sortedP = [...livePitches].sort((a, b) => a - b);
    const medianPitch = sortedP[Math.floor(sortedP.length / 2)];
    const pitchTolerance = Math.max(38, profile.pitchStdHz * 1.75);
    const pitchDiff = Math.abs(medianPitch - profile.meanPitchHz) / pitchTolerance;
    const pitchScore = Math.exp(-0.36 * pitchDiff * pitchDiff);

    finalScore =
      0.34 * templateScore +
      0.24 * cosMeanScore +
      0.18 * gaussianScore +
      0.12 * pitchScore +
      0.07 * formantScore +
      0.05 * centroidScore;
  } else {
    finalScore =
      0.4 * templateScore +
      0.26 * cosMeanScore +
      0.2 * gaussianScore +
      0.08 * formantScore +
      0.06 * centroidScore;
  }

  const clamped = Math.max(0, Math.min(1, finalScore));
  const scorePct = Math.round(clamped * 100);
  const authorized = clamped >= threshold;

  return {
    authorized,
    score: clamped,
    scorePct,
    threshold,
    minMatchPct,
    voicedFrames: frames.length,
    reason: authorized
      ? `Owner voice verified (${scorePct}% in ${minMatchPct}%–100% zone)`
      : `Voice biometric mismatch (${scorePct}% < ${minMatchPct}%)`,
  };
}

type ProfileListener = (profile: OwnerVoiceProfile | null) => void;

class VoiceBiometricsService {
  private profile: OwnerVoiceProfile | null = null;
  private listeners = new Set<ProfileListener>();

  // Passive capture session for verifying Push-to-Talk speech recognition commands
  private captureStream: MediaStream | null = null;
  private captureCtx: AudioContext | null = null;
  private captureProc: ScriptProcessorNode | null = null;
  private captureFrames: VoiceFrameFeatures[] = [];
  private lastAdaptAtMs = 0;

  constructor() {
    this.profile = this.loadProfile();
  }

  private loadProfile(): OwnerVoiceProfile | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as OwnerVoiceProfile;
      if (
        parsed &&
        Array.isArray(parsed.mfccMean) &&
        (parsed.mfccMean.length === NUM_MFCC || parsed.mfccMean.length === 12) &&
        Array.isArray(parsed.mfccStd) &&
        parsed.mfccStd.length === parsed.mfccMean.length
      ) {
        // Ensure default 70%–100% match zone on loaded profiles
        if (typeof parsed.minMatchPct !== 'number' || Number.isNaN(parsed.minMatchPct)) {
          parsed.minMatchPct = DEFAULT_MIN_MATCH_PCT;
          parsed.sensitivity = 'balanced';
        }
        return parsed;
      }
    } catch {}
    return null;
  }

  private persistProfile() {
    if (typeof window === 'undefined') return;
    try {
      if (this.profile) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {}
    this.listeners.forEach((cb) => cb(this.profile));
  }

  public subscribe(listener: ProfileListener): () => void {
    this.listeners.add(listener);
    listener(this.profile);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getProfile(): OwnerVoiceProfile | null {
    return this.profile;
  }

  public isEnforcing(): boolean {
    return Boolean(this.profile && this.profile.enabled);
  }

  public saveProfile(profile: OwnerVoiceProfile): void {
    this.profile = profile;
    this.persistProfile();
  }

  public setEnabled(enabled: boolean): void {
    if (!this.profile) return;
    this.profile = { ...this.profile, enabled };
    this.persistProfile();
  }

  public setSensitivity(sensitivity: VoiceLockSensitivity): void {
    if (!this.profile) return;
    const minMatchPct = Math.round(SENSITIVITY_THRESHOLDS[sensitivity] * 100);
    this.profile = { ...this.profile, sensitivity, minMatchPct };
    this.persistProfile();
  }

  public setMinMatchPct(pct: number): void {
    if (!this.profile) return;
    const clamped = Math.max(60, Math.min(90, Math.round(pct)));
    const sensitivity: VoiceLockSensitivity =
      clamped <= 67 ? 'relaxed' : clamped <= 75 ? 'balanced' : 'strict';
    this.profile = { ...this.profile, minMatchPct: clamped, sensitivity };
    this.persistProfile();
  }

  public clearProfile(): void {
    this.profile = null;
    this.persistProfile();
  }

  /**
   * Adds an extra owner voice sample directly into the existing voiceprint
   * to maximize recognition accuracy across tones, rooms, and speaking speeds.
   */
  public boostProfileWithFrames(newFrames: VoiceFrameFeatures[]): OwnerVoiceProfile | null {
    if (!this.profile || newFrames.length < 4) return this.profile;

    // If upgrading from legacy v1 (12-MFCC), rebuild cleanly into v2 using the new high-res sample
    if (this.profile.version < 2 || this.profile.mfccMean.length !== NUM_MFCC) {
      const upgraded = buildOwnerVoiceProfile(
        newFrames,
        this.profile.ownerName,
        this.profile.sensitivity,
        this.profile.minMatchPct || DEFAULT_MIN_MATCH_PCT
      );
      upgraded.enabled = this.profile.enabled;
      upgraded.boostCount = (this.profile.boostCount || 0) + 1;
      this.profile = upgraded;
      this.persistProfile();
      return this.profile;
    }

    const alpha = 0.25; // Blend 25% new voice variation into global mean
    const sampleMean = new Array(NUM_MFCC).fill(0);
    let wSum = 0;
    let cSum = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;

    for (const f of newFrames) {
      const w = f.voiceQuality;
      wSum += w;
      for (let i = 0; i < NUM_MFCC; i++) sampleMean[i] += f.mfcc[i] * w;
      cSum += f.spectralCentroidHz * w;
      b0 += f.bandRatios[0] * w;
      b1 += f.bandRatios[1] * w;
      b2 += f.bandRatios[2] * w;
    }
    for (let i = 0; i < NUM_MFCC; i++) sampleMean[i] /= wSum;

    const nextMean = this.profile.mfccMean.map((v, i) => v * (1 - alpha) + sampleMean[i] * alpha);
    const nextStd = this.profile.mfccStd.map((s, i) => {
      const spread = Math.abs(sampleMean[i] - nextMean[i]);
      return Math.max(0.65, Math.min(4.2, s * 0.85 + Math.max(s, spread * 1.15) * 0.15));
    });

    // Add new sample prototype(s) to subTemplates (cap at MAX_SUB_TEMPLATES)
    const existingTemplates = [...(this.profile.subTemplates || [this.profile.mfccMean])];
    const newProtos = buildSubTemplates(newFrames, NUM_MFCC).slice(0, 2);
    for (const proto of newProtos) {
      if (existingTemplates.length < MAX_SUB_TEMPLATES) {
        existingTemplates.push(proto);
      } else {
        // Blend into closest existing prototype to enrich it
        let bestIdx = 0;
        let bestSim = -2;
        for (let idx = 0; idx < existingTemplates.length; idx++) {
          const sim = cosineSimilarity(proto, existingTemplates[idx]);
          if (sim > bestSim) {
            bestSim = sim;
            bestIdx = idx;
          }
        }
        existingTemplates[bestIdx] = existingTemplates[bestIdx].map(
          (val, d) => val * 0.72 + proto[d] * 0.28
        );
      }
    }

    const samplePitches = newFrames.map((f) => f.pitchHz).filter((p): p is number => p !== null);
    let nextPitch = this.profile.meanPitchHz;
    if (samplePitches.length >= 2) {
      const avgP = samplePitches.reduce((a, b) => a + b, 0) / samplePitches.length;
      nextPitch = Math.round(this.profile.meanPitchHz * 0.78 + avgP * 0.22);
    }

    const prevBands = this.profile.bandRatioMean || [b0 / wSum, b1 / wSum, b2 / wSum];
    const nextBands: [number, number, number] = [
      prevBands[0] * (1 - alpha) + (b0 / wSum) * alpha,
      prevBands[1] * (1 - alpha) + (b1 / wSum) * alpha,
      prevBands[2] * (1 - alpha) + (b2 / wSum) * alpha,
    ];

    this.profile = {
      ...this.profile,
      sampleCount: this.profile.sampleCount + newFrames.length,
      mfccMean: nextMean,
      mfccStd: nextStd,
      subTemplates: existingTemplates,
      bandRatioMean: nextBands,
      meanPitchHz: nextPitch,
      meanCentroidHz: Math.round(this.profile.meanCentroidHz * (1 - alpha) + (cSum / wSum) * alpha),
      boostCount: (this.profile.boostCount || 0) + 1,
    };
    this.persistProfile();
    return this.profile;
  }

  /**
   * Gentle online self-learning: when owner is confidently verified (e.g. >= threshold + 8%),
   * subtly adapts the voiceprint (3% EMA) to current room acoustics & mic placement.
   */
  public adaptProfileOnline(frames: VoiceFrameFeatures[], score: number): void {
    if (!this.profile || this.profile.version < 2 || frames.length < 3) return;
    const minThresh = (this.profile.minMatchPct || DEFAULT_MIN_MATCH_PCT) / 100;
    if (score < minThresh + 0.08) return;

    const now = performance.now();
    if (now - this.lastAdaptAtMs < 6000) return;
    this.lastAdaptAtMs = now;

    const alpha = 0.03;
    const avg = new Array(NUM_MFCC).fill(0);
    let wSum = 0;
    for (const f of frames) {
      const w = f.voiceQuality;
      wSum += w;
      for (let i = 0; i < NUM_MFCC; i++) avg[i] += f.mfcc[i] * w;
    }
    if (wSum <= 0) return;
    for (let i = 0; i < NUM_MFCC; i++) avg[i] /= wSum;

    const nextMean = this.profile.mfccMean.map((v, i) => v * (1 - alpha) + avg[i] * alpha);
    this.profile = {
      ...this.profile,
      mfccMean: nextMean,
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    } catch {}
  }

  public verifyFrames(
    frames: VoiceFrameFeatures[],
    thresholdOffset = 0
  ): VoiceVerificationResult {
    if (!this.profile || !this.profile.enabled) {
      return {
        authorized: true,
        score: 1,
        scorePct: 100,
        threshold: 0,
        minMatchPct: 0,
        voicedFrames: frames.length,
        reason: 'Voice lock not active',
      };
    }

    const baseThreshold =
      typeof this.profile.minMatchPct === 'number'
        ? this.profile.minMatchPct / 100
        : SENSITIVITY_THRESHOLDS[this.profile.sensitivity] ?? 0.7;
    const effectiveThreshold = Math.max(0.55, Math.min(0.92, baseThreshold + thresholdOffset));
    const result = scoreFramesAgainstProfile(frames, this.profile, effectiveThreshold);

    if (result.authorized && thresholdOffset >= -0.02) {
      this.adaptProfileOnline(frames, result.score);
    }

    return result;
  }

  /**
   * Records a clean voice sample (~durationMs) with an 85 Hz high-pass rumble filter
   * and returns extracted voiced frames + live mic level callback.
   */
  public async recordSampleFrames(
    durationMs = 3000,
    onLevel?: (level: number, frameCount: number) => void,
    signal?: AbortSignal
  ): Promise<VoiceFrameFeatures[]> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone access requires a secure HTTPS browser context.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
      video: false,
    });

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    const source = ctx.createMediaStreamSource(stream);
    // Clean 85 Hz high-pass filter strips AC/fan/handling rumble before DSP analysis
    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 85;
    highpass.Q.value = 0.707;

    const processor = ctx.createScriptProcessor(2048, 1, 1);
    const silentGain = ctx.createGain();
    silentGain.gain.value = 0;

    const collected: VoiceFrameFeatures[] = [];

    return new Promise<VoiceFrameFeatures[]>((resolve, reject) => {
      let finished = false;
      const cleanup = () => {
        if (finished) return;
        finished = true;
        try {
          processor.onaudioprocess = null;
          processor.disconnect();
          highpass.disconnect();
          source.disconnect();
          silentGain.disconnect();
        } catch {}
        stream.getTracks().forEach((t) => t.stop());
        ctx.close().catch(() => {});
      };

      const onAbort = () => {
        cleanup();
        reject(new Error('Recording cancelled'));
      };
      signal?.addEventListener('abort', onAbort, { once: true });

      processor.onaudioprocess = (e) => {
        if (finished) return;
        const input = e.inputBuffer.getChannelData(0);
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / input.length);
        const extracted = extractVoiceFramesFromBuffer(input, ctx.sampleRate, 0.013);
        if (extracted.length > 0) {
          collected.push(...extracted);
        }
        onLevel?.(Math.min(1, rms * 6.5), collected.length);
      };

      source.connect(highpass);
      highpass.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      window.setTimeout(() => {
        signal?.removeEventListener('abort', onAbort);
        cleanup();
        resolve(collected);
      }, durationMs);
    });
  }

  /**
   * Starts lightweight passive audio capture alongside Web Speech API Push-to-Talk.
   */
  public async startPassiveCapture(): Promise<void> {
    this.stopPassiveCapture();
    this.captureFrames = [];
    if (!this.isEnforcing()) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      });

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 85;

      const proc = ctx.createScriptProcessor(2048, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      proc.onaudioprocess = (e) => {
        const input = e.inputBuffer.getChannelData(0);
        const frames = extractVoiceFramesFromBuffer(input, ctx.sampleRate, 0.014);
        if (frames.length > 0) {
          this.captureFrames.push(...frames);
          if (this.captureFrames.length > 64) {
            this.captureFrames.splice(0, this.captureFrames.length - 64);
          }
        }
      };

      source.connect(highpass);
      highpass.connect(proc);
      proc.connect(silentGain);
      silentGain.connect(ctx.destination);

      this.captureStream = stream;
      this.captureCtx = ctx;
      this.captureProc = proc;
    } catch {
      this.stopPassiveCapture();
    }
  }

  /**
   * Evaluates passive capture frames collected during a push-to-talk utterance and stops capture.
   */
  public finishPassiveVerification(): VoiceVerificationResult {
    const frames = [...this.captureFrames];
    this.stopPassiveCapture();

    if (!this.isEnforcing()) {
      return {
        authorized: true,
        score: 1,
        scorePct: 100,
        threshold: 0,
        minMatchPct: 0,
        voicedFrames: frames.length,
        reason: 'Voice lock off',
      };
    }

    if (frames.length < 2) {
      return {
        authorized: true,
        score: 1,
        scorePct: 100,
        threshold: 0,
        minMatchPct: this.profile?.minMatchPct ?? DEFAULT_MIN_MATCH_PCT,
        voicedFrames: frames.length,
        reason: 'Insufficient parallel audio frames',
      };
    }

    return this.verifyFrames(frames);
  }

  public stopPassiveCapture(): void {
    if (this.captureProc) {
      try {
        this.captureProc.onaudioprocess = null;
        this.captureProc.disconnect();
      } catch {}
      this.captureProc = null;
    }
    if (this.captureStream) {
      this.captureStream.getTracks().forEach((t) => t.stop());
      this.captureStream = null;
    }
    if (this.captureCtx) {
      this.captureCtx.close().catch(() => {});
      this.captureCtx = null;
    }
    this.captureFrames = [];
  }
}

export const voiceBiometrics = new VoiceBiometricsService();
