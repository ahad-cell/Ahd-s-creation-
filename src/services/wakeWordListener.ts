/**
 * Zero-Beep Hands-Free Wake Word Listener ("Hello Jarvis" / "Jarvis Mic On").
 *
 * Why Silent Web Audio VAD?
 * On Android Chrome, restarting webkitSpeechRecognition every few seconds after
 * silence plays a loud system mic-on/off beep repeatedly. Instead, this listener
 * stays in 100% SILENT local Web Audio voice-activity monitoring (zero restarts,
 * zero system beeps) while idle, and only activates a single SpeechRecognition
 * check window when real human speech rises above the adaptive room noise floor.
 */

import {
  VoiceFrameFeatures,
  extractVoiceFramesFromBuffer,
  voiceBiometrics,
} from './voiceBiometrics';

const WAKE_PHRASES = [
  'hello jarvis',
  'halo jarvis',
  'hullo jarvis',
  'hello jarves',
  'hello jarvish',
  'hello charvis',
  'hey jarvis',
  'hey jarves',
  'hi jarvis',
  'ok jarvis',
  'okay jarvis',
  'suno jarvis',
  'sun jarvis',
  'bhai jarvis',
  'jarvis bhai',
  'jarvis suno',
  'jarvis mic on',
  'jarvis mike on',
  'jarvis on',
  'wake up jarvis',
  'jarvis wake up',
  'hello friday',
  'hey friday',
  'female friday',
  'friday mic on',
  'friday on',
  'wake up friday',
  'हेलो जार्विस',
  'हे जार्विस',
  'सुनो जार्विस',
  'जार्विस माइक ऑन',
  'जार्विस ऑन',
  'हेलो फ्राइडे',
  'हे फ्राइडे',
  'फ्राइडे माइक ऑन',
  'फ्राइडे ऑन',
];

// When VAD wakes SpeechRecognition right as the user begins saying "Hello Jarvis",
// the first syllable ("Hello") can trip the gate while "Jarvis" lands in recognition.
const VAD_WAKE_KEYWORDS = [
  'jarvis',
  'jarves',
  'jarvish',
  'charvis',
  'darvis',
  'जार्विस',
  'friday',
  'फ्राइडे',
];

const SLEEP_PHRASES = [
  'sleep mode',
  'jarvis sleep',
  'friday sleep',
  'go to sleep',
  'so jao jarvis',
  'jarvis so jao',
  'standby mode',
  'स्लीप मोड',
  'जार्विस स्लीप',
];

export function isFridayWakeTranscript(transcript: string): boolean {
  const lower = transcript.toLowerCase();
  return lower.includes('friday') || lower.includes('फ्राइडे');
}

export function matchesWakePhrase(transcript: string, allowShortKeyword = false): boolean {
  const lower = transcript.toLowerCase().trim();
  if (!lower) return false;
  const cleaned = lower.replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (WAKE_PHRASES.some((phrase) => cleaned.includes(phrase) || lower.includes(phrase))) {
    return true;
  }
  if (allowShortKeyword) {
    return VAD_WAKE_KEYWORDS.some((kw) => cleaned.includes(kw) || lower.includes(kw));
  }
  return false;
}

export function matchesSleepPhrase(transcript: string): boolean {
  const lower = transcript.toLowerCase().trim();
  if (!lower) return false;
  const cleaned = lower.replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ').replace(/\s+/g, ' ').trim();
  return SLEEP_PHRASES.some((phrase) => cleaned.includes(phrase) || lower.includes(phrase));
}

export interface WakeWordCallbacks {
  onWakeDetected: (matchedTranscript: string) => void;
  onUnauthorizedWake?: (scorePct: number) => void;
  onStatusChange?: (listening: boolean) => void;
  onHeardText?: (text: string) => void;
  onNeedsUserGesture?: () => void;
  onError?: (message: string) => void;
}

export class WakeWordListener {
  private recognition: any = null;
  private vadStream: MediaStream | null = null;
  private vadAudioCtx: AudioContext | null = null;
  private vadAnalyser: AnalyserNode | null = null;
  private vadInterval: number | null = null;
  private vadSamples = new Float32Array(2048);
  private vadVoiceFrames: VoiceFrameFeatures[] = [];
  private lastUnauthorizedNotifyAt = 0;
  private noiseFloor = 0.01;
  private speechStreak = 0;

  private shouldRun = false;
  private isListening = false;
  private cooldownTimer: number | null = null;
  private recognitionWindowTimer: number | null = null;
  private callbacks: WakeWordCallbacks;
  private supported = false;
  private visibilityHandler: (() => void) | null = null;

  constructor(callbacks: WakeWordCallbacks) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined') {
      const SpeechRec =
        (window as unknown as Record<string, any>).SpeechRecognition ||
        (window as unknown as Record<string, any>).webkitSpeechRecognition;
      this.supported = Boolean(SpeechRec);
    }
  }

  public isSupported(): boolean {
    return this.supported;
  }

  public isActive(): boolean {
    return this.shouldRun;
  }

  public start(): boolean {
    if (typeof window === 'undefined') return false;
    const SpeechRec =
      (window as unknown as Record<string, any>).SpeechRecognition ||
      (window as unknown as Record<string, any>).webkitSpeechRecognition;

    if (!SpeechRec) {
      return false;
    }

    if (this.shouldRun && (this.vadStream || this.recognition)) {
      return true;
    }

    this.clearTimers();
    this.shouldRun = true;
    this.attachVisibilityGuard();

    if (typeof document !== 'undefined' && document.hidden) {
      return true;
    }

    // Start in 100% SILENT Web Audio VAD mode (no repeated SpeechRecognition beeps!)
    void this.startSilentVad();
    return true;
  }

  public stop(): void {
    this.shouldRun = false;
    this.clearTimers();
    this.detachVisibilityGuard();
    this.stopRecognitionOnly();
    this.stopVadOnly();

    if (this.isListening) {
      this.isListening = false;
      this.callbacks.onStatusChange?.(false);
    }
  }

  private clearTimers() {
    if (this.cooldownTimer !== null) {
      window.clearTimeout(this.cooldownTimer);
      this.cooldownTimer = null;
    }
    if (this.recognitionWindowTimer !== null) {
      window.clearTimeout(this.recognitionWindowTimer);
      this.recognitionWindowTimer = null;
    }
  }

  private attachVisibilityGuard() {
    if (this.visibilityHandler || typeof document === 'undefined') return;
    this.visibilityHandler = () => {
      if (!this.shouldRun) return;
      if (document.hidden) {
        this.clearTimers();
        this.stopRecognitionOnly();
        this.stopVadOnly();
      } else if (!this.vadStream && !this.recognition) {
        void this.startSilentVad();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);
  }

  private detachVisibilityGuard() {
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
  }

  private stopVadOnly() {
    if (this.vadInterval !== null) {
      window.clearInterval(this.vadInterval);
      this.vadInterval = null;
    }
    if (this.vadAnalyser) {
      try {
        this.vadAnalyser.disconnect();
      } catch {}
      this.vadAnalyser = null;
    }
    if (this.vadStream) {
      this.vadStream.getTracks().forEach((t) => t.stop());
      this.vadStream = null;
    }
    if (this.vadAudioCtx) {
      this.vadAudioCtx.close().catch(() => {});
      this.vadAudioCtx = null;
    }
    this.speechStreak = 0;
    this.vadVoiceFrames = [];
  }

  private stopRecognitionOnly() {
    if (this.recognitionWindowTimer !== null) {
      window.clearTimeout(this.recognitionWindowTimer);
      this.recognitionWindowTimer = null;
    }
    if (this.recognition) {
      try {
        this.recognition.onresult = null;
        this.recognition.onerror = null;
        this.recognition.onend = null;
        this.recognition.onstart = null;
        this.recognition.abort();
      } catch {
        try {
          this.recognition.stop();
        } catch {}
      }
      this.recognition = null;
    }
  }

  private async startSilentVad(): Promise<void> {
    if (!this.shouldRun || this.vadStream || this.recognition) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onNeedsUserGesture?.();
      return;
    }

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

      if (!this.shouldRun) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtx) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }

      if (!this.shouldRun) {
        stream.getTracks().forEach((t) => t.stop());
        audioCtx.close().catch(() => {});
        return;
      }

      const source = audioCtx.createMediaStreamSource(stream);
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 85;
      highpass.Q.value = 0.707;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(highpass);
      highpass.connect(analyser);

      this.vadStream = stream;
      this.vadAudioCtx = audioCtx;
      this.vadAnalyser = analyser;
      this.vadSamples = new Float32Array(analyser.fftSize);
      this.noiseFloor = 0.01;
      this.speechStreak = 0;

      if (!this.isListening) {
        this.isListening = true;
        this.callbacks.onStatusChange?.(true);
      }

      // High-precision 75ms silent VAD loop — zero Android mic beeps, full 2048-sample voiceprint fidelity
      this.vadInterval = window.setInterval(() => {
        if (!this.shouldRun || !this.vadAnalyser || !this.vadAudioCtx) return;
        this.vadAnalyser.getFloatTimeDomainData(this.vadSamples);

        let sumSq = 0;
        for (let i = 0; i < this.vadSamples.length; i++) {
          sumSq += this.vadSamples[i] * this.vadSamples[i];
        }
        const rms = Math.sqrt(sumSq / this.vadSamples.length);

        const triggerThreshold = Math.max(0.025, this.noiseFloor * 2.4);
        if (rms > triggerThreshold) {
          this.speechStreak++;

          if (voiceBiometrics.isEnforcing()) {
            const frames = extractVoiceFramesFromBuffer(
              this.vadSamples,
              this.vadAudioCtx.sampleRate,
              0.013
            );
            if (frames.length > 0) {
              this.vadVoiceFrames.push(...frames);
            }
            // Wait ~225ms to collect rich voiced frames before opening SpeechRecognition
            if (this.speechStreak >= 3) {
              if (this.vadVoiceFrames.length >= 3) {
                const auth = voiceBiometrics.verifyFrames(this.vadVoiceFrames, -0.05);
                if (!auth.authorized) {
                  // Unauthorized speaker — stay 100% silent and ignore them completely
                  this.speechStreak = 0;
                  this.vadVoiceFrames = [];
                  const now = performance.now();
                  if (now - this.lastUnauthorizedNotifyAt > 2500) {
                    this.lastUnauthorizedNotifyAt = now;
                    this.callbacks.onUnauthorizedWake?.(auth.scorePct);
                  }
                  return;
                }
              }
              this.stopVadOnly();
              this.openSingleRecognitionWindow();
            }
          } else if (this.speechStreak >= 2) {
            // Require ~150ms of sustained speech energy so brief clicks/taps don't trigger
            this.stopVadOnly();
            this.openSingleRecognitionWindow();
          }
        } else {
          this.speechStreak = 0;
          this.vadVoiceFrames = [];
          // Smoothly adapt to ambient room noise (fan, AC, etc.)
          this.noiseFloor = this.noiseFloor * 0.95 + rms * 0.05;
        }
      }, 75);
    } catch (err: any) {
      this.stopVadOnly();
      this.shouldRun = false;
      if (this.isListening) {
        this.isListening = false;
        this.callbacks.onStatusChange?.(false);
      }
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        this.callbacks.onNeedsUserGesture?.();
      } else {
        this.callbacks.onNeedsUserGesture?.();
      }
    }
  }

  private openSingleRecognitionWindow() {
    if (!this.shouldRun) return;

    const SpeechRec =
      (window as unknown as Record<string, any>).SpeechRecognition ||
      (window as unknown as Record<string, any>).webkitSpeechRecognition;

    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.lang = 'en-IN';

      // Cap recognition window to 14s so it returns to silent VAD instead of looping forever
      this.recognitionWindowTimer = window.setTimeout(() => {
        if (this.recognition === rec) {
          try {
            rec.stop();
          } catch {}
        }
      }, 14000);

      rec.onresult = (event: any) => {
        if (!this.shouldRun) return;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          for (let alt = 0; alt < result.length; alt++) {
            const transcript = String(result[alt]?.transcript || '').trim();
            if (!transcript) continue;

            this.callbacks.onHeardText?.(transcript);

            if (matchesWakePhrase(transcript, true)) {
              this.stop();
              this.callbacks.onWakeDetected(transcript);
              return;
            }
          }
        }
      };

      rec.onerror = (event: any) => {
        const errCode = event?.error;
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          this.stop();
          this.callbacks.onNeedsUserGesture?.();
        }
      };

      rec.onend = () => {
        if (this.recognitionWindowTimer !== null) {
          window.clearTimeout(this.recognitionWindowTimer);
          this.recognitionWindowTimer = null;
        }
        this.recognition = null;
        this.callbacks.onHeardText?.('');

        if (this.shouldRun) {
          // Return smoothly to 100% SILENT VAD after a brief 3s cooldown (ZERO repeated SpeechRecognition restarts!)
          this.cooldownTimer = window.setTimeout(() => {
            if (this.shouldRun && !this.vadStream && !this.recognition) {
              void this.startSilentVad();
            }
          }, 3000);
        } else if (this.isListening) {
          this.isListening = false;
          this.callbacks.onStatusChange?.(false);
        }
      };

      this.recognition = rec;
      rec.start();
    } catch {
      this.recognition = null;
      if (this.shouldRun) {
        this.cooldownTimer = window.setTimeout(() => {
          if (this.shouldRun) {
            void this.startSilentVad();
          }
        }, 4000);
      }
    }
  }
}
