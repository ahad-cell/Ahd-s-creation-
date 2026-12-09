import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  Lock,
  Mic,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_MIN_MATCH_PCT,
  ENROLLMENT_PHRASES,
  OwnerVoiceProfile,
  VoiceFrameFeatures,
  VoiceLockSensitivity,
  VoiceVerificationResult,
  buildOwnerVoiceProfile,
  voiceBiometrics,
} from '../services/voiceBiometrics';
import { soundFx } from '../services/soundFx';

interface VoiceBiometricsModalProps {
  open: boolean;
  onClose: () => void;
}

export const VoiceBiometricsModal: React.FC<VoiceBiometricsModalProps> = ({ open, onClose }) => {
  const [profile, setProfile] = useState<OwnerVoiceProfile | null>(() => voiceBiometrics.getProfile());
  const [enrolling, setEnrolling] = useState(false);
  const [enrollStep, setEnrollStep] = useState<number>(0); // 0, 1, 2
  const [recordedStepFrames, setRecordedStepFrames] = useState<VoiceFrameFeatures[][]>([[], [], []]);
  const [isRecordingStep, setIsRecordingStep] = useState(false);
  const [liveLevel, setLiveLevel] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [isTesting, setIsTesting] = useState(false);
  const [isBoosting, setIsBoosting] = useState(false);
  const [testResult, setTestResult] = useState<VoiceVerificationResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return voiceBiometrics.subscribe((next) => {
      setProfile(next);
    });
  }, []);

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsRecordingStep(false);
      setIsTesting(false);
      setIsBoosting(false);
      setLiveLevel(0);
      setStatusError(null);
      setStatusNotice(null);
    }
  }, [open]);

  if (!open) return null;

  const minMatchPct = profile?.minMatchPct ?? DEFAULT_MIN_MATCH_PCT;

  const startFreshEnrollment = () => {
    soundFx.playClick();
    setStatusError(null);
    setStatusNotice(null);
    setTestResult(null);
    setRecordedStepFrames([[], [], []]);
    setEnrollStep(0);
    setEnrolling(true);
  };

  const handleRecordPhrase = async (stepIndex: number) => {
    if (isRecordingStep || isTesting || isBoosting) return;
    setStatusError(null);
    setStatusNotice(null);
    setIsRecordingStep(true);
    setLiveLevel(0);
    soundFx.playPowerUp();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const frames = await voiceBiometrics.recordSampleFrames(
        3000,
        (lvl) => setLiveLevel(lvl),
        controller.signal
      );

      if (frames.length < 3) {
        soundFx.playAlert();
        setStatusError(
          'Awaz bahut kam aayi — mic ke thoda paas aakar phrase dobara clearly bolein.'
        );
        return;
      }

      const nextSteps = [...recordedStepFrames];
      nextSteps[stepIndex] = frames;
      setRecordedStepFrames(nextSteps);
      soundFx.playConfirm();

      if (stepIndex < ENROLLMENT_PHRASES.length - 1) {
        setEnrollStep(stepIndex + 1);
      } else {
        // All 3 phrases recorded — build & lock MAX-POWER v2 Owner Voiceprint (70%-100% default)!
        const allFrames = nextSteps.flat();
        const built = buildOwnerVoiceProfile(
          allFrames,
          'Ahad',
          'balanced',
          profile?.minMatchPct ?? DEFAULT_MIN_MATCH_PCT
        );
        voiceBiometrics.saveProfile(built);
        soundFx.playJarvisChime();
        setEnrolling(false);
        setTestResult(null);
        setStatusNotice(
          `MAX POWER Voiceprint save ho gaya (${built.minMatchPct}%–100% match allowed).`
        );
      }
    } catch (err: any) {
      if (err?.message !== 'Recording cancelled') {
        soundFx.playAlert();
        setStatusError(err?.message || 'Microphone capture failed. Permission check karein.');
      }
    } finally {
      abortRef.current = null;
      setIsRecordingStep(false);
      setLiveLevel(0);
    }
  };

  const handleBoostVoice = async () => {
    if (isRecordingStep || isTesting || isBoosting || !profile) return;
    setStatusError(null);
    setStatusNotice(null);
    setIsBoosting(true);
    setLiveLevel(0);
    soundFx.playPowerUp();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const frames = await voiceBiometrics.recordSampleFrames(
        3000,
        (lvl) => setLiveLevel(lvl),
        controller.signal
      );

      if (frames.length < 4) {
        soundFx.playAlert();
        setStatusError('Clear awaz capture nahi hui — 3 second normal tone mein bolein.');
        return;
      }

      const updated = voiceBiometrics.boostProfileWithFrames(frames);
      soundFx.playJarvisChime();
      setTestResult(null);
      setStatusNotice(
        `Voice Power Boosted! Ab ${updated?.sampleCount || 0} vocal samples & ${
          updated?.subTemplates?.length || 1
        } vocal templates active hain.`
      );
    } catch (err: any) {
      if (err?.message !== 'Recording cancelled') {
        soundFx.playAlert();
        setStatusError(err?.message || 'Voice boost capture failed.');
      }
    } finally {
      abortRef.current = null;
      setIsBoosting(false);
      setLiveLevel(0);
    }
  };

  const handleTestVoice = async () => {
    if (isRecordingStep || isTesting || isBoosting || !profile) return;
    setStatusError(null);
    setStatusNotice(null);
    setTestResult(null);
    setIsTesting(true);
    setLiveLevel(0);
    soundFx.playClick();

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const frames = await voiceBiometrics.recordSampleFrames(
        2600,
        (lvl) => setLiveLevel(lvl),
        controller.signal
      );

      if (frames.length < 2) {
        soundFx.playAlert();
        setStatusError('Koi clear awaz detect nahi hui. Dobara 2 second ke liye bolein.');
        return;
      }

      const result = voiceBiometrics.verifyFrames(frames);
      setTestResult(result);
      if (result.authorized) {
        soundFx.playConfirm();
      } else {
        soundFx.playAlert();
      }
    } catch (err: any) {
      if (err?.message !== 'Recording cancelled') {
        setStatusError(err?.message || 'Voice test failed.');
      }
    } finally {
      abortRef.current = null;
      setIsTesting(false);
      setLiveLevel(0);
    }
  };

  const handleClose = () => {
    abortRef.current?.abort();
    soundFx.playClick();
    onClose();
  };

  const isLocked = Boolean(profile && profile.enabled);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-3 sm:p-5">
      <div className="relative w-full max-w-lg rounded-2xl bg-[#030a18]/98 border border-cyan-500/60 shadow-[0_0_50px_rgba(0,0,0,0.85)] overflow-hidden hud-bracket">
        <div className="absolute inset-0 hud-scanline pointer-events-none opacity-40" />

        {/* Header */}
        <div className="relative z-10 flex items-center justify-between px-5 py-4 border-b border-cyan-800/60 bg-black/50">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg border border-cyan-500/60 bg-cyan-950/60 flex items-center justify-center text-cyan-400">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-hud text-sm sm:text-base font-bold text-white tracking-wider">
                OWNER VOICE LOCK · MAX POWER
              </h2>
              <p className="font-mono-tech text-[11px] text-cyan-400/80">
                MATCH ZONE: {minMatchPct}% – 100% · 16-MFCC MULTI-TEMPLATE ENGINE
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close voice biometric modal"
            className="p-2 rounded-lg text-cyan-300/75 hover:text-white hover:bg-cyan-950/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="relative z-10 p-5 space-y-4 font-mono-tech text-xs max-h-[82vh] overflow-y-auto">
          {/* Status Card */}
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
              isLocked
                ? 'bg-emerald-950/35 border-emerald-400/60'
                : profile
                ? 'bg-amber-950/25 border-amber-400/50'
                : 'bg-cyan-950/35 border-cyan-700/50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {isLocked ? (
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-hud text-xs font-bold text-white tracking-wider">
                  {isLocked
                    ? `VOICE LOCK ACTIVE (${minMatchPct}%–100%)`
                    : profile
                    ? 'VOICEPRINT SAVED · LOCK PAUSED'
                    : 'VOICEPRINT NOT ENROLLED'}
                </p>
                <p className="text-[11px] text-cyan-200/80 mt-0.5">
                  {isLocked
                    ? `Pitch ~${profile?.meanPitchHz}Hz · ${profile?.sampleCount} frames · ${
                        profile?.subTemplates?.length || 1
                      } vocal profiles · Auto-Learning ON`
                    : profile
                    ? 'Lock ON karein taaki sirf aapki awaz (70%–100% match) par JARVIS chale.'
                    : 'Apni awaz ke 3 chhote samples record karein (10 sec).'}
                </p>
              </div>
            </div>

            {profile && !enrolling && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  voiceBiometrics.setEnabled(!profile.enabled);
                }}
                className={`px-3 py-1.5 rounded-lg border font-hud text-[10px] font-bold tracking-wider flex items-center gap-1.5 shrink-0 cursor-pointer transition-all ${
                  profile.enabled
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-white/5 border-cyan-600/60 text-cyan-200 hover:text-white'
                }`}
              >
                {profile.enabled ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                <span>{profile.enabled ? 'LOCKED' : 'ENABLE'}</span>
              </button>
            )}
          </div>

          {/* 3-Step Enrollment Flow */}
          {enrolling || !profile ? (
            <div className="p-4 rounded-xl bg-black/60 border border-cyan-600/50 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="font-hud text-xs font-bold text-cyan-300 tracking-wider">
                  STEP {enrollStep + 1} OF {ENROLLMENT_PHRASES.length} · MAX POWER CALIBRATION
                </span>
                <div className="flex items-center gap-1.5">
                  {ENROLLMENT_PHRASES.map((_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 w-6 rounded-full transition-all ${
                        recordedStepFrames[idx].length > 0
                          ? 'bg-emerald-400'
                          : idx === enrollStep
                          ? 'bg-cyan-400 animate-pulse'
                          : 'bg-cyan-950 border border-cyan-800'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-cyan-950/40 border border-cyan-700/60 text-center space-y-1.5">
                <p className="text-[10px] uppercase tracking-widest text-cyan-400/80">
                  Button dabakar apni normal awaz mein ye bolein:
                </p>
                <p className="text-sm sm:text-base font-bold text-white leading-snug">
                  "{ENROLLMENT_PHRASES[enrollStep]}"
                </p>
              </div>

              {/* Live Mic Level Meter */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] text-cyan-400/80">
                  <span className="flex items-center gap-1">
                    <Volume2 className="w-3 h-3" />
                    {isRecordingStep ? 'RECORDING HD VOICEPRINT (3s)...' : 'MIC READY'}
                  </span>
                  <span>{Math.round(liveLevel * 100)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-black border border-cyan-900 overflow-hidden">
                  <div
                    className="h-full bg-cyan-400 transition-all duration-75"
                    style={{ width: `${Math.max(4, Math.round(liveLevel * 100))}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRecordingStep}
                  onClick={() => handleRecordPhrase(enrollStep)}
                  className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-400 border-2 border-cyan-400 text-cyan-200 hover:text-black font-hud text-xs font-bold tracking-widest flex items-center justify-center gap-2 transition-all disabled:opacity-60 cursor-pointer"
                >
                  <Mic className={`w-4 h-4 ${isRecordingStep ? 'animate-ping' : ''}`} />
                  <span>
                    {isRecordingStep
                      ? 'SUN RAHA HOON · BOLEIN...'
                      : `RECORD SAMPLE ${enrollStep + 1} / 3`}
                  </span>
                </button>

                {profile && (
                  <button
                    type="button"
                    disabled={isRecordingStep}
                    onClick={() => setEnrolling(false)}
                    className="min-h-[46px] px-3.5 py-2 rounded-xl bg-black/60 border border-cyan-800 text-cyan-300 hover:text-white text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Match Range Selector (70%–100% default, never 100% rigid!) */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-cyan-800/50 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-hud text-[11px] font-bold text-cyan-300 tracking-wider">
                    REQUIRED MATCH RANGE
                  </span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/50 font-hud text-[11px] font-bold text-emerald-300">
                    {minMatchPct}% – 100% ALLOWED
                  </span>
                </div>

                <div className="space-y-1.5">
                  <input
                    type="range"
                    min={60}
                    max={90}
                    step={1}
                    value={minMatchPct}
                    onChange={(e) => voiceBiometrics.setMinMatchPct(Number(e.target.value))}
                    aria-label="Minimum voice match percentage"
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[10px] text-cyan-300/70">
                    <span>60% (Easy)</span>
                    <span className="text-emerald-300 font-bold">70%–100% (Default)</span>
                    <span>90% (Ultra Strict)</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'relaxed', label: '65% – 100%', hint: 'Noisy room' },
                      { id: 'balanced', label: '70% – 100%', hint: 'Recommended' },
                      { id: 'strict', label: '78% – 100%', hint: 'High lock' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundFx.playClick();
                        voiceBiometrics.setSensitivity(opt.id as VoiceLockSensitivity);
                      }}
                      className={`px-2 py-2 rounded-lg border text-center transition-all cursor-pointer ${
                        profile.sensitivity === opt.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-white font-bold'
                          : 'bg-black/50 border-cyan-900/60 text-cyan-300/70 hover:text-white'
                      }`}
                    >
                      <div className="font-hud text-[10px] tracking-wider">{opt.label}</div>
                      <div className="text-[9px] opacity-75 mt-0.5">{opt.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* MAX POWER Voice Booster (+1 Extra Training Sample) */}
              <div className="p-3.5 rounded-xl bg-cyan-950/30 border border-cyan-500/45 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-hud text-[11px] font-bold text-white tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                      <span>BOOST VOICE RECOGNITION POWER</span>
                    </p>
                    <p className="text-[10px] text-cyan-200/80 mt-0.5">
                      1 extra 3s sample jodkar apni awaz ki pehchan aur strong karein
                      {profile.boostCount ? ` (Boosted ×${profile.boostCount})` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBoosting || isTesting}
                    onClick={handleBoostVoice}
                    className="px-3 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-400 border border-cyan-400 text-cyan-200 hover:text-black font-hud text-[10px] font-bold tracking-wider flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${isBoosting ? 'animate-spin' : ''}`} />
                    <span>{isBoosting ? 'BOOSTING...' : '+ BOOST'}</span>
                  </button>
                </div>

                {isBoosting && (
                  <div className="space-y-1">
                    <p className="text-[10px] text-cyan-300">
                      Normal ya tez awaz mein kuch bhi 3 second bolein...
                    </p>
                    <div className="w-full h-2 rounded-full bg-black border border-cyan-900 overflow-hidden">
                      <div
                        className="h-full bg-cyan-400 transition-all duration-75"
                        style={{ width: `${Math.max(5, Math.round(liveLevel * 100))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Live Voice Verification Tester */}
              <div className="p-3.5 rounded-xl bg-black/50 border border-cyan-800/50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="font-hud text-[11px] font-bold text-white tracking-wider">
                      LIVE VOICE MATCH TEST
                    </p>
                    <p className="text-[10px] text-cyan-300/75">
                      Apni ya kisi aur ki awaz bolkar turant % match check karein
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isTesting || isBoosting}
                    onClick={handleTestVoice}
                    className="px-3.5 py-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-400 border border-cyan-400 text-cyan-200 hover:text-black font-hud text-[10px] font-bold tracking-wider flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-60 shrink-0"
                  >
                    <Mic className={`w-3.5 h-3.5 ${isTesting ? 'animate-ping' : ''}`} />
                    <span>{isTesting ? 'TESTING...' : 'TEST VOICE'}</span>
                  </button>
                </div>

                {isTesting && (
                  <div className="w-full h-2 rounded-full bg-black border border-cyan-900 overflow-hidden">
                    <div
                      className="h-full bg-cyan-400 transition-all duration-75"
                      style={{ width: `${Math.max(5, Math.round(liveLevel * 100))}%` }}
                    />
                  </div>
                )}

                {testResult && (
                  <div className="space-y-2">
                    <div
                      className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                        testResult.authorized
                          ? 'bg-emerald-950/40 border-emerald-400/60 text-emerald-200'
                          : 'bg-red-950/45 border-red-500/60 text-red-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-bold">
                        {testResult.authorized ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" />
                        )}
                        <span>
                          {testResult.authorized
                            ? `OWNER VERIFIED (${testResult.minMatchPct}%–100% ZONE)`
                            : `BLOCKED (< ${testResult.minMatchPct}% REQUIRED)`}
                        </span>
                      </span>
                      <span className="font-hud text-sm font-bold shrink-0">
                        {testResult.scorePct}%
                      </span>
                    </div>

                    {/* Visual 0..100% match bar with highlighted allowed zone */}
                    <div className="relative w-full h-2.5 rounded-full bg-black border border-cyan-900/80 overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 right-0 bg-emerald-500/20 border-l border-emerald-400/70"
                        style={{ left: `${testResult.minMatchPct}%` }}
                      />
                      <div
                        className={`h-full transition-all duration-300 ${
                          testResult.authorized ? 'bg-emerald-400' : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.max(4, Math.min(100, testResult.scorePct))}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Re-calibrate / Clear Actions */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={startFreshEnrollment}
                  className="flex-1 py-2 px-3 rounded-lg bg-cyan-950/50 hover:bg-cyan-900/50 border border-cyan-700/60 text-cyan-200 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>RE-RECORD VOICE</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playAlert();
                    voiceBiometrics.clearProfile();
                    setTestResult(null);
                    setStatusNotice(null);
                  }}
                  className="py-2 px-3 rounded-lg bg-red-950/35 hover:bg-red-950/65 border border-red-800/60 text-red-300 hover:text-white flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>DELETE</span>
                </button>
              </div>
            </>
          )}

          {statusNotice && (
            <div className="p-2.5 rounded-lg bg-emerald-950/45 border border-emerald-500/50 text-emerald-200 text-[11px]">
              {statusNotice}
            </div>
          )}

          {statusError && (
            <div className="p-2.5 rounded-lg bg-red-950/50 border border-red-500/50 text-red-200 text-[11px]">
              {statusError}
            </div>
          )}

          <p className="text-[10px] text-cyan-300/60 leading-relaxed">
            MAX POWER Engine: 1024-pt FFT + 32 Mel bands + 16 MFCC + Multi-Template matching + 85Hz noise filter + online self-learning. 70%–100% match par aapki awaz turant verify hogi aur baaki sab block rahenge.
          </p>
        </div>
      </div>
    </div>
  );
};
