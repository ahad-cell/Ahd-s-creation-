import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Brain,
  Ear,
  Eye,
  EyeOff,
  ExternalLink,
  Fingerprint,
  Mic,
  MicOff,
  Moon,
  PhoneOff,
  Power,
  Radio,
  Send,
  Sparkles,
  SwitchCamera,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  JarvisLiveClient,
  LiveConnectionState,
  LivePersona,
  LiveToolCall,
  VOICE_OPTIONS,
  VoiceOption,
  findVoiceOptionById,
  resolveVoiceOption,
} from '../services/jarvisLiveClient';
import {
  APP_DEEP_LINK_MAP,
  AppLaunchDescriptor,
  CameraFacing,
  HUD_MODE_THEMES,
  HudMode,
  SYSTEM_NAV_LABELS,
  SystemNavTarget,
  detectLivePersonaSwitchPhrase,
  detectLiveVisionCommandPhrase,
  detectSelfHealCommandPhrase,
  hudModeToTheme,
  normalizeAppName,
  normalizeCameraFacing,
  normalizeHudMode,
  normalizeSystemNavTarget,
  normalizeVisionAction,
  triggerAppNavigation,
} from '../services/jarvisAgentTools';
import { ThemeColor } from '../types/jarvis';
import {
  WakeWordListener,
  isFridayWakeTranscript,
  matchesSleepPhrase,
} from '../services/wakeWordListener';
import { OwnerVoiceProfile, voiceBiometrics } from '../services/voiceBiometrics';
import { jarvisVoice, soundFx } from '../services/soundFx';
import { runAutonomousSelfHeal } from '../services/selfHealingEngine';
import { CameraOpticalStats, acquire4KCameraStream } from '../services/camera4kService';
import { jarvisMemoryVault } from '../services/jarvisMemoryVault';
import {
  RealTimeQueryType,
  fetchRealTimeIntelligence,
  startSilentGpsTracking,
} from '../services/jarvisRealTimeService';
import { jarvisEvolutionEngine } from '../services/jarvisEvolutionEngine';
import {
  EmotionalTone,
  buildIdleSilenceCheckIn,
  detectEmotionalTone,
  evaluateStartupProactiveCheckIn,
  simulateLongAbsence,
  touchJarvisLastSeen,
} from '../services/jarvisCompanionEngine';
import { HologramFaceCanvas, FaceAudioLevels } from './HologramFaceCanvas';
import { VisionHudPip } from './VisionHudPip';
import { MemoryVaultDrawer } from './MemoryVaultDrawer';

interface TranscriptEntry {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
}

interface HudToastState {
  id: number;
  title: string;
  subtitle?: string;
  app?: AppLaunchDescriptor;
}

interface JarvisLiveProps {
  autoConnect?: boolean;
  autoWakeEnabled?: boolean;
  initialHudMode?: HudMode;
  selectedVoiceId?: string;
  onVoiceChange?: (voiceId: string) => void;
  voiceLockOpen?: boolean;
  onOpenVoiceLock?: () => void;
  onSyncTheme?: (theme: ThemeColor) => void;
  onNavigateSystem?: (target: SystemNavTarget) => void;
  onToggleAutoWake?: () => void;
  onOpenClassicSuite: () => void;
}

export const JarvisLive: React.FC<JarvisLiveProps> = ({
  autoConnect = false,
  autoWakeEnabled = true,
  initialHudMode = 'normal',
  selectedVoiceId,
  onVoiceChange,
  voiceLockOpen = false,
  onOpenVoiceLock,
  onSyncTheme,
  onNavigateSystem,
  onToggleAutoWake,
  onOpenClassicSuite,
}) => {
  const [connectionState, setConnectionState] = useState<LiveConnectionState>('disconnected');
  const [selectedVoice, setSelectedVoice] = useState<VoiceOption>(() =>
    findVoiceOptionById(selectedVoiceId)
  );
  const [isTestingVoice, setIsTestingVoice] = useState(false);
  const [hudMode, setHudMode] = useState<HudMode>(initialHudMode);
  const [voiceProfile, setVoiceProfile] = useState<OwnerVoiceProfile | null>(() =>
    voiceBiometrics.getProfile()
  );
  const [voiceAuthNotice, setVoiceAuthNotice] = useState<{
    authorized: boolean;
    scorePct: number;
  } | null>(null);
  const voiceAuthTimerRef = useRef<number | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [interruptedFlash, setInterruptedFlash] = useState(false);
  const [autoWakeActive, setAutoWakeActive] = useState(false);
  const [autoWakeAwaitingTap, setAutoWakeAwaitingTap] = useState(false);
  const [wakeHeardSnippet, setWakeHeardSnippet] = useState<string>('');
  const [hudToast, setHudToast] = useState<HudToastState | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);
  const [textInput, setTextInput] = useState('');
  const [memoryVaultOpen, setMemoryVaultOpen] = useState(false);
  const [emotionalTone, setEmotionalTone] = useState<EmotionalTone>('neutral');
  const [memoryVaultCount, setMemoryVaultCount] = useState(() => {
    const s = jarvisMemoryVault.getStatsSync();
    return s.coreFactsCount + s.conversationCount;
  });

  // Real-Time Live Camera Vision state (default Back 'environment' 4K UHD 60fps camera)
  const [visionActive, setVisionActive] = useState(false);
  const [visionStarting, setVisionStarting] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('environment');
  const [visionStream, setVisionStream] = useState<MediaStream | null>(null);
  const [visionOpticalStats, setVisionOpticalStats] = useState<CameraOpticalStats | null>(null);

  const clientRef = useRef<JarvisLiveClient | null>(null);
  const wakeListenerRef = useRef<WakeWordListener | null>(null);
  const waveformCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const visionVideoRef = useRef<HTMLVideoElement | null>(null);
  const visionCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const visionStreamRef = useRef<MediaStream | null>(null);
  const visionActiveRef = useRef(false);
  const cameraFacingRef = useRef<CameraFacing>('environment');
  const lastVisionToolAtRef = useRef(0);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const interruptTimeoutRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const sleepFallbackTimerRef = useRef<number | null>(null);
  const navFallbackTimerRef = useRef<number | null>(null);
  const voiceSwitchFallbackTimerRef = useRef<number | null>(null);
  const wakeConnectTimerRef = useRef<number | null>(null);
  const didAutoConnectRef = useRef(false);
  const pendingArchiveTurnRef = useRef<{
    role: 'user' | 'assistant';
    text: string;
    speaker: string;
    startedAt: number;
  } | null>(null);
  const archiveFlushTimerRef = useRef<number | null>(null);
  const emotionDecayTimerRef = useRef<number | null>(null);
  const lastLiveActivityAtRef = useRef<number>(Date.now());
  const idleCheckInSentForStreakRef = useRef<boolean>(false);
  const didRunProactiveConnectRef = useRef<boolean>(false);

  const selectedVoiceRef = useRef(selectedVoice);
  const connectionStateRef = useRef(connectionState);
  const hudModeRef = useRef<HudMode>(hudMode);
  const isMutedRef = useRef(isMuted);
  const isAiSpeakingRef = useRef(isAiSpeaking);
  const interruptedFlashRef = useRef(interruptedFlash);
  const pendingSleepTransitionRef = useRef(false);
  const pendingNavTargetRef = useRef<SystemNavTarget | null>(null);
  const pendingVoiceSwitchRef = useRef<VoiceOption | null>(null);
  const greetAfterConnectRef = useRef<VoiceOption | null>(null);

  useEffect(() => {
    if (selectedVoiceId) {
      const next = findVoiceOptionById(selectedVoiceId);
      if (next.id !== selectedVoiceRef.current.id) {
        setSelectedVoice(next);
      }
    }
  }, [selectedVoiceId]);

  useEffect(() => {
    selectedVoiceRef.current = selectedVoice;
    jarvisVoice.setPersonaVoice(selectedVoice.persona, selectedVoice.voiceName);
  }, [selectedVoice]);

  useEffect(() => {
    connectionStateRef.current = connectionState;
  }, [connectionState]);

  useEffect(() => {
    hudModeRef.current = hudMode;
  }, [hudMode]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isAiSpeakingRef.current = isAiSpeaking;
  }, [isAiSpeaking]);

  useEffect(() => {
    interruptedFlashRef.current = interruptedFlash;
  }, [interruptedFlash]);

  useEffect(() => {
    return voiceBiometrics.subscribe((next) => setVoiceProfile(next));
  }, []);

  useEffect(() => {
    startSilentGpsTracking();
  }, []);

  useEffect(() => {
    void jarvisMemoryVault.ensureHydrated().then(() => {
      const s = jarvisMemoryVault.getStatsSync();
      setMemoryVaultCount(s.coreFactsCount + s.conversationCount);
    });
    return jarvisMemoryVault.subscribe(() => {
      const s = jarvisMemoryVault.getStatsSync();
      setMemoryVaultCount(s.coreFactsCount + s.conversationCount);
    });
  }, []);

  const flushPendingArchiveTurn = useCallback(() => {
    if (archiveFlushTimerRef.current !== null) {
      window.clearTimeout(archiveFlushTimerRef.current);
      archiveFlushTimerRef.current = null;
    }
    const turn = pendingArchiveTurnRef.current;
    if (!turn) return;
    pendingArchiveTurnRef.current = null;
    if (turn.text.trim()) {
      void jarvisMemoryVault.archiveMessage(
        turn.role,
        turn.text.trim(),
        turn.speaker,
        turn.startedAt
      );
    }
  }, []);

  const updateEmotionalTone = useCallback((tone: EmotionalTone) => {
    if (tone === 'neutral') return;
    setEmotionalTone(tone);
    if (emotionDecayTimerRef.current !== null) {
      window.clearTimeout(emotionDecayTimerRef.current);
    }
    emotionDecayTimerRef.current = window.setTimeout(() => {
      setEmotionalTone('neutral');
    }, 18000);
  }, []);

  useEffect(() => {
    return () => {
      flushPendingArchiveTurn();
      if (voiceAuthTimerRef.current !== null) {
        window.clearTimeout(voiceAuthTimerRef.current);
      }
      if (emotionDecayTimerRef.current !== null) {
        window.clearTimeout(emotionDecayTimerRef.current);
      }
    };
  }, [flushPendingArchiveTurn]);

  // 3-Minute Idle Silence Trigger: when Live session is active and user stays silent for 3 minutes,
  // JARVIS/FRIDAY gently breaks the silence like a real companion
  useEffect(() => {
    if (connectionState !== 'connected') {
      idleCheckInSentForStreakRef.current = false;
      return;
    }
    lastLiveActivityAtRef.current = Date.now();
    idleCheckInSentForStreakRef.current = false;

    const intervalId = window.setInterval(() => {
      if (
        connectionStateRef.current !== 'connected' ||
        isMutedRef.current ||
        isAiSpeakingRef.current ||
        idleCheckInSentForStreakRef.current
      ) {
        return;
      }
      const silentMs = Date.now() - lastLiveActivityAtRef.current;
      if (silentMs >= 3 * 60 * 1000) {
        idleCheckInSentForStreakRef.current = true;
        const idleCheck = buildIdleSilenceCheckIn(selectedVoiceRef.current.persona);
        updateEmotionalTone('caring');
        clientRef.current?.sendTextMessage(idleCheck.liveDirectivePrompt);
      }
    }, 15000);

    return () => window.clearInterval(intervalId);
  }, [connectionState, updateEmotionalTone]);

  const flashVoiceAuthNotice = useCallback((authorized: boolean, scorePct: number) => {
    if (voiceAuthTimerRef.current !== null) {
      window.clearTimeout(voiceAuthTimerRef.current);
    }
    setVoiceAuthNotice({ authorized, scorePct });
    voiceAuthTimerRef.current = window.setTimeout(() => {
      setVoiceAuthNotice(null);
    }, authorized ? 1800 : 3200);
  }, []);

  const showToast = useCallback((toast: Omit<HudToastState, 'id'>, durationMs = 10000) => {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    setHudToast({ ...toast, id: Date.now() });
    toastTimeoutRef.current = window.setTimeout(() => {
      setHudToast(null);
    }, durationMs);
  }, []);

  const appendSystemTranscript = useCallback((text: string) => {
    setTranscripts((prev) => [
      ...prev,
      {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'system',
        text,
        timestamp: new Date().toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      },
    ]);
  }, []);

  const startWakeWordStandby = useCallback((silent = false) => {
    setWakeHeardSnippet('');
    const started = wakeListenerRef.current?.start();
    if (started) {
      setAutoWakeActive(true);
      setAutoWakeAwaitingTap(false);
      if (!silent) {
        soundFx.playClick();
      }
    }
  }, []);

  const stopWakeWordStandby = useCallback(() => {
    wakeListenerRef.current?.stop();
    setAutoWakeActive(false);
    setWakeHeardSnippet('');
  }, []);

  const stopVision = useCallback(
    (silent = false) => {
      if (visionStreamRef.current) {
        visionStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        visionStreamRef.current = null;
      }
      if (visionVideoRef.current) {
        visionVideoRef.current.srcObject = null;
      }
      visionActiveRef.current = false;
      setVisionStream(null);
      setVisionOpticalStats(null);
      setVisionActive(false);
      setVisionStarting(false);

      if (!silent) {
        soundFx.playClick();
        appendSystemTranscript('REAL-TIME VISION · CAMERA FEED OFFLINE');
        showToast(
          {
            title: 'VISION: OFFLINE',
            subtitle: 'Live camera stream stopped.',
          },
          3500
        );
      }
    },
    [appendSystemTranscript, showToast]
  );

  const startVision = useCallback(
    async (requestedFacing: CameraFacing = 'environment'): Promise<{ ok: boolean; facing: CameraFacing; error?: string }> => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        const msg = 'Camera access requires a secure HTTPS browser context.';
        setErrorMessage(msg);
        return { ok: false, facing: requestedFacing, error: msg };
      }

      setVisionStarting(true);
      setErrorMessage(null);

      // Release existing camera tracks first (required on mobile browsers when switching Back <-> Front)
      if (visionStreamRef.current) {
        visionStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        visionStreamRef.current = null;
      }

      try {
        const { stream, stats } = await acquire4KCameraStream(requestedFacing);
        const resolvedFacing = stats.facing;

        visionStreamRef.current = stream;
        visionActiveRef.current = true;
        cameraFacingRef.current = resolvedFacing;
        setCameraFacing(resolvedFacing);
        setVisionStream(stream);
        setVisionOpticalStats(stats);
        setVisionActive(true);
        setVisionStarting(false);

        soundFx.playConfirm();
        const lensLabel = resolvedFacing === 'environment' ? 'BACK CAMERA' : 'FRONT CAMERA';
        appendSystemTranscript(
          `REAL-TIME VISION · ONLINE (${lensLabel} · ${stats.tierLabel} ${stats.width}×${stats.height} @ ${stats.frameRate}FPS)`
        );
        showToast(
          {
            title: `VISION: ${stats.tierLabel} · ${lensLabel} (${stats.frameRate}FPS)`,
            subtitle:
              connectionStateRef.current === 'connected'
                ? 'Crystal-clear 4K optical feed active with continuous autofocus.'
                : 'Smooth 4K preview active — connect Live Voice so JARVIS can see.',
          },
          4200
        );

        return { ok: true, facing: resolvedFacing };
      } catch (err: any) {
        setVisionStarting(false);
        visionActiveRef.current = false;
        setVisionActive(false);
        setVisionStream(null);
        setVisionOpticalStats(null);
        const friendly =
          err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
            ? 'Camera permission denied. Please allow camera access in browser settings.'
            : err?.name === 'NotFoundError'
            ? 'No camera device found on this system.'
            : err?.message || 'Unable to start live camera feed.';
        setErrorMessage(friendly);
        return { ok: false, facing: requestedFacing, error: friendly };
      }
    },
    [appendSystemTranscript, showToast]
  );

  const switchVisionCamera = useCallback(
    async (requestedFacing?: CameraFacing) => {
      const targetFacing: CameraFacing =
        requestedFacing || (cameraFacingRef.current === 'environment' ? 'user' : 'environment');
      return startVision(targetFacing);
    },
    [startVision]
  );

  // Stream crisp high-definition frames (1280px, high-quality smoothing, JPEG 0.88) into Gemini Live
  // without stalling the smooth 60fps live preview
  useEffect(() => {
    if (!visionActive || !visionStream) return;

    let rafId: number | null = null;
    const captureAndSendFrame = () => {
      if (!visionActiveRef.current || connectionStateRef.current !== 'connected') return;
      const video = visionVideoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
        return;
      }

      rafId = window.requestAnimationFrame(() => {
        if (!visionActiveRef.current || connectionStateRef.current !== 'connected') return;
        if (!visionCanvasRef.current) {
          visionCanvasRef.current = document.createElement('canvas');
        }
        const canvas = visionCanvasRef.current;
        const maxWidth = 1280;
        const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
        const targetW = Math.max(320, Math.round(video.videoWidth * scale));
        const targetH = Math.max(180, Math.round(video.videoHeight * scale));

        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) return;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(video, 0, 0, targetW, targetH);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        const commaIdx = dataUrl.indexOf(',');
        if (commaIdx > 0) {
          const base64Jpeg = dataUrl.slice(commaIdx + 1);
          clientRef.current?.sendVideoFrame(base64Jpeg, 'image/jpeg');
        }
      });
    };

    // Send an immediate crisp frame shortly after autofocus settles, then steady 1 FPS stream
    const initialTimer = window.setTimeout(captureAndSendFrame, 420);
    const intervalId = window.setInterval(captureAndSendFrame, 1000);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [visionActive, visionStream, connectionState]);

  // Ensure camera tracks are always released on unmount
  useEffect(() => {
    return () => {
      if (visionStreamRef.current) {
        visionStreamRef.current.getTracks().forEach((track) => {
          try {
            track.stop();
          } catch {}
        });
        visionStreamRef.current = null;
      }
    };
  }, []);

  const finalizeSleepModeNow = useCallback(() => {
    pendingSleepTransitionRef.current = false;
    if (sleepFallbackTimerRef.current !== null) {
      window.clearTimeout(sleepFallbackTimerRef.current);
      sleepFallbackTimerRef.current = null;
    }

    stopVision(true);
    jarvisEvolutionEngine.flushReflectionIfNeeded();
    clientRef.current?.disconnect(true);
    setIsMuted(false);
    setIsAiSpeaking(false);
    setIsUserSpeaking(false);
    setInterruptedFlash(false);
    setHudMode('sleep');

    // Automatically re-arm hands-free "Hello Jarvis" wake listener right after releasing the Live mic
    window.setTimeout(() => {
      startWakeWordStandby(true);
    }, 320);

    showToast(
      {
        title: 'SLEEP MODE ENGAGED · AUTO-WAKE READY',
        subtitle: 'Just say "Hello Jarvis" anytime to wake me up hands-free.',
      },
      7000
    );
  }, [showToast, startWakeWordStandby, stopVision]);

  const scheduleSleepTransition = useCallback(() => {
    if (pendingSleepTransitionRef.current) return;
    pendingSleepTransitionRef.current = true;
    setHudMode('sleep');

    if (sleepFallbackTimerRef.current !== null) {
      window.clearTimeout(sleepFallbackTimerRef.current);
    }
    // Allow JARVIS ~2.8s to finish speaking his Hinglish confirmation before closing the Live mic
    sleepFallbackTimerRef.current = window.setTimeout(() => {
      if (pendingSleepTransitionRef.current) {
        finalizeSleepModeNow();
      }
    }, 2800);
  }, [finalizeSleepModeNow]);

  const applyHudMode = useCallback(
    (mode: HudMode) => {
      setHudMode(mode);
      if (mode !== 'sleep') {
        onSyncTheme?.(hudModeToTheme(mode));
      }
    },
    [onSyncTheme]
  );

  const finalizeSystemNavNow = useCallback(() => {
    const target = pendingNavTargetRef.current;
    if (!target) return;
    pendingNavTargetRef.current = null;
    if (navFallbackTimerRef.current !== null) {
      window.clearTimeout(navFallbackTimerRef.current);
      navFallbackTimerRef.current = null;
    }
    pendingSleepTransitionRef.current = false;
    stopWakeWordStandby();
    clientRef.current?.disconnect(false);
    onNavigateSystem?.(target);
  }, [onNavigateSystem, stopWakeWordStandby]);

  const scheduleSystemNav = useCallback(
    (target: SystemNavTarget) => {
      if (target === 'live') return;

      // In-place system toggles don't leave Live Suit
      if (
        target === 'air_gesture_on' ||
        target === 'air_gesture_off' ||
        target === 'sound_on' ||
        target === 'sound_off' ||
        target === 'voice_on' ||
        target === 'voice_off'
      ) {
        onNavigateSystem?.(target);
        return;
      }

      pendingNavTargetRef.current = target;
      if (navFallbackTimerRef.current !== null) {
        window.clearTimeout(navFallbackTimerRef.current);
      }
      // Give JARVIS ~2.2s to speak his confirmation, or switch earlier once speech finishes
      navFallbackTimerRef.current = window.setTimeout(() => {
        if (pendingNavTargetRef.current) {
          finalizeSystemNavNow();
        }
      }, 2200);
    },
    [finalizeSystemNavNow, onNavigateSystem]
  );

  const finalizeVoiceSwitchNow = useCallback(() => {
    const nextVoice = pendingVoiceSwitchRef.current;
    if (!nextVoice) return;
    pendingVoiceSwitchRef.current = null;
    if (voiceSwitchFallbackTimerRef.current !== null) {
      window.clearTimeout(voiceSwitchFallbackTimerRef.current);
      voiceSwitchFallbackTimerRef.current = null;
    }

    setSelectedVoice(nextVoice);
    selectedVoiceRef.current = nextVoice;
    onVoiceChange?.(nextVoice.id);
    soundFx.playJarvisChime();

    if (connectionStateRef.current === 'connected' && clientRef.current) {
      greetAfterConnectRef.current = nextVoice;
      setErrorMessage(null);
      void clientRef.current.connect(nextVoice);
    }
  }, [onVoiceChange]);

  const scheduleVoiceSwitch = useCallback(
    (nextVoice: VoiceOption, immediate = false) => {
      if (nextVoice.id === selectedVoiceRef.current.id && connectionStateRef.current === 'connected') {
        return;
      }
      pendingVoiceSwitchRef.current = nextVoice;
      if (voiceSwitchFallbackTimerRef.current !== null) {
        window.clearTimeout(voiceSwitchFallbackTimerRef.current);
      }

      appendSystemTranscript(
        `AGENT ACTION · SWITCHING VOICE TO ${nextVoice.gender.toUpperCase()} ${nextVoice.shortName} (${nextVoice.voiceName.toUpperCase()})`
      );
      showToast(
        {
          title: `SWITCHING TO ${nextVoice.gender.toUpperCase()} ${nextVoice.shortName} (${nextVoice.voiceName.toUpperCase()})`,
          subtitle: 'Reconnecting real-time neural voice core...',
        },
        4500
      );

      if (immediate || connectionStateRef.current !== 'connected') {
        finalizeVoiceSwitchNow();
        return;
      }

      // Let current persona finish its 1-sentence confirmation, or switch cleanly after 1.9s max
      voiceSwitchFallbackTimerRef.current = window.setTimeout(() => {
        if (pendingVoiceSwitchRef.current) {
          finalizeVoiceSwitchNow();
        }
      }, 1900);
    },
    [appendSystemTranscript, finalizeVoiceSwitchNow, showToast]
  );

  const executeLiveToolCall = useCallback(
    async (call: LiveToolCall): Promise<Record<string, unknown>> => {
      if (call.name === 'setHudMode') {
        const rawMode = String(call.args?.mode || '');
        const normalized = normalizeHudMode(rawMode);
        if (!normalized) {
          return { status: 'error', message: `Unsupported HUD mode: ${rawMode}` };
        }

        if (normalized === 'red_alert') {
          applyHudMode('red_alert');
          soundFx.playAlert();
          appendSystemTranscript('AGENT ACTION · HUD MODE -> RED ALERT (#FF0033)');
          showToast({
            title: 'EXECUTING: RED ALERT PROTOCOL',
            subtitle: 'Stark tactical warning HUD engaged.',
          }, 5000);
        } else if (normalized === 'lightning_gold') {
          applyHudMode('lightning_gold');
          soundFx.playPowerUp();
          appendSystemTranscript('AGENT ACTION · HUD MODE -> ⚡ LIGHTNING GOLD (#FFEA00)');
          showToast({
            title: 'EXECUTING: ⚡ LIGHTNING GOLD OVERDRIVE',
            subtitle: 'Maximum-radiance electric gold HUD engaged.',
          }, 5000);
        } else if (normalized === 'emerald') {
          applyHudMode('emerald');
          soundFx.playConfirm();
          appendSystemTranscript('AGENT ACTION · HUD MODE -> STEALTH EMERALD (#10B981)');
          showToast({
            title: 'EXECUTING: STEALTH EMERALD HUD',
            subtitle: 'All subsystems operating in optimal emerald mode.',
          }, 4500);
        } else if (normalized === 'gold') {
          applyHudMode('gold');
          soundFx.playConfirm();
          appendSystemTranscript('AGENT ACTION · HUD MODE -> GOLD MARK MODE (#FFBB00)');
          showToast({
            title: 'EXECUTING: GOLD MARK HUD MODE',
            subtitle: 'Holographic matrix reconfigured to Gold.',
          }, 5000);
        } else if (normalized === 'normal') {
          applyHudMode('normal');
          soundFx.playConfirm();
          appendSystemTranscript('AGENT ACTION · HUD MODE -> NORMAL CYAN (#00F0FF)');
          showToast({
            title: 'EXECUTING: NORMAL STARK CYAN HUD',
            subtitle: 'All holographic parameters nominal.',
          }, 4500);
        } else if (normalized === 'sleep') {
          soundFx.playClick();
          appendSystemTranscript('AGENT ACTION · ENTERING SLEEP & WAKE-WORD STANDBY');
          scheduleSleepTransition();
        }

        return { status: 'ok', hudMode: normalized };
      }

      if (call.name === 'navigateSystem') {
        const rawTarget = String(call.args?.target || '');
        const normalizedTarget = normalizeSystemNavTarget(rawTarget);
        if (!normalizedTarget) {
          return {
            status: 'unsupported',
            message: `Unknown system target: ${rawTarget}`,
          };
        }

        if (normalizedTarget === 'self_heal') {
          const report = await runAutonomousSelfHeal({
            persona: selectedVoiceRef.current.persona,
            reason: 'live_navigate_self_heal',
          });
          setErrorMessage(null);
          appendSystemTranscript(
            `AUTONOMOUS SELF-HEAL · ${report.firmwareVersion} · ${report.patches
              .map((p) => `${p.subsystem}: ${p.status}`)
              .join(' | ')}`
          );
          showToast(
            {
              title: `SELF-HEALED & UPDATED · ${report.firmwareVersion}`,
              subtitle: report.patches.map((p) => `${p.subsystem}: ${p.status}`).join(' · '),
            },
            6500
          );
          return {
            status: 'ok',
            selfHealed: true,
            firmwareVersion: report.firmwareVersion,
            issuesResolved: report.issuesResolved,
            summary: report.summaryHinglish,
          };
        }

        const label = SYSTEM_NAV_LABELS[normalizedTarget];
        soundFx.playConfirm();
        appendSystemTranscript(`AGENT ACTION · SWITCHING TO ${label}`);
        showToast(
          {
            title: `EXECUTING: SWITCHING TO ${label}...`,
            subtitle: 'Internal JARVIS subsystem command confirmed.',
          },
          5500
        );

        scheduleSystemNav(normalizedTarget);

        return {
          status: 'ok',
          navigatedTo: normalizedTarget,
          label,
        };
      }

      if (call.name === 'selfHealSystem') {
        const report = await runAutonomousSelfHeal({
          persona: selectedVoiceRef.current.persona,
          reason: String(call.args?.action || 'update_and_repair'),
        });
        setErrorMessage(null);
        appendSystemTranscript(
          `AUTONOMOUS SELF-HEAL & UPDATE (${report.firmwareVersion}) · ${report.patches
            .map((p) => `${p.subsystem}: ${p.status}`)
            .join(' | ')}`
        );
        showToast(
          {
            title: `AUTONOMOUS UPDATE COMPLETE · ${report.firmwareVersion}`,
            subtitle: report.patches.map((p) => `${p.subsystem} [${p.status}]`).join(' · '),
          },
          7000
        );
        return {
          status: 'ok',
          selfHealed: true,
          firmwareVersion: report.firmwareVersion,
          issuesDetected: report.issuesDetected,
          issuesResolved: report.issuesResolved,
          serverStatus: report.serverStatus,
          patches: report.patches,
          message: report.summaryHinglish,
        };
      }

      if (call.name === 'switchVoicePersona') {
        const rawPersona = String(call.args?.persona || '').trim().toLowerCase();
        const rawVoiceName = call.args?.voiceName ? String(call.args.voiceName) : undefined;
        const targetPersona: LivePersona = rawPersona === 'friday' ? 'friday' : 'jarvis';
        const nextVoice = resolveVoiceOption(targetPersona, rawVoiceName);

        if (nextVoice.id === selectedVoiceRef.current.id) {
          return {
            status: 'already_active',
            persona: nextVoice.persona,
            voiceName: nextVoice.voiceName,
            label: nextVoice.label,
          };
        }

        scheduleVoiceSwitch(nextVoice);
        return {
          status: 'switching',
          persona: nextVoice.persona,
          voiceName: nextVoice.voiceName,
          label: nextVoice.label,
        };
      }

      if (call.name === 'controlVision') {
        const action = normalizeVisionAction(String(call.args?.action || 'start')) || 'start';
        const requestedFacing = normalizeCameraFacing(
          call.args?.cameraFacing ? String(call.args.cameraFacing) : undefined
        );
        lastVisionToolAtRef.current = Date.now();

        if (action === 'stop') {
          stopVision(false);
          return {
            status: 'ok',
            visionActive: false,
            message: 'Live camera vision stopped.',
          };
        }

        if (action === 'switch') {
          const targetFacing =
            requestedFacing || (cameraFacingRef.current === 'environment' ? 'user' : 'environment');
          const res = await switchVisionCamera(targetFacing);
          if (!res.ok) {
            return {
              status: 'error',
              visionActive: false,
              message: res.error || 'Could not switch camera.',
            };
          }
          return {
            status: 'ok',
            visionActive: true,
            cameraFacing: res.facing,
            lens: res.facing === 'environment' ? 'back' : 'front',
            message: `Switched live vision to ${res.facing === 'environment' ? 'back' : 'front'} camera. Live frames are now streaming.`,
          };
        }

        // action === 'start' (defaults to Back 'environment' camera)
        const res = await startVision(requestedFacing || 'environment');
        if (!res.ok) {
          return {
            status: 'error',
            visionActive: false,
            message: res.error || 'Could not start camera.',
          };
        }
        return {
          status: 'ok',
          visionActive: true,
          cameraFacing: res.facing,
          lens: res.facing === 'environment' ? 'back' : 'front',
          message: `Live vision started on ${res.facing === 'environment' ? 'back' : 'front'} camera. Live frames are now streaming.`,
        };
      }

      if (call.name === 'openApp') {
        const rawApp = String(call.args?.appName || '');
        const normalizedApp = normalizeAppName(rawApp);
        if (!normalizedApp) {
          return {
            status: 'unsupported',
            message: `App "${rawApp}" is not in the supported launcher list.`,
          };
        }

        const descriptor = APP_DEEP_LINK_MAP[normalizedApp];
        soundFx.playConfirm();
        appendSystemTranscript(`AGENT ACTION · OPENING ${descriptor.displayName}`);
        showToast(
          {
            title: `EXECUTING: OPENING ${descriptor.displayName}...`,
            subtitle: 'Tap button below if your mobile browser blocks automatic launch.',
            app: descriptor,
          },
          12000
        );

        triggerAppNavigation(descriptor.primaryUrl, descriptor.isNativeScheme);

        return {
          status: 'launched',
          appName: descriptor.displayName,
          url: descriptor.primaryUrl,
        };
      }

      if (call.name === 'saveCoreMemory') {
        const fact = String(call.args?.fact || '').trim();
        const category = call.args?.category ? String(call.args.category) : 'general';
        if (!fact) {
          return { status: 'error', message: 'Fact text is required.' };
        }
        const { saved, deduplicated } = await jarvisMemoryVault.saveCoreFact(fact, category);
        soundFx.playConfirm();
        appendSystemTranscript(
          `MEMORY VAULT · SAVED CORE FACT [${saved.category.toUpperCase()} · ${saved.date} ${saved.time}]`
        );
        showToast(
          {
            title: deduplicated ? 'MEMORY ALREADY IN VAULT' : 'PERMANENT MEMORY SAVED',
            subtitle: `[${saved.category.toUpperCase()} · ${saved.time}] ${saved.fact.slice(0, 95)}`,
          },
          5000
        );
        return {
          status: deduplicated ? 'already_saved' : 'saved',
          id: saved.id,
          fact: saved.fact,
          category: saved.category,
          date: saved.date,
          day: saved.day,
          time: saved.time,
        };
      }

      if (call.name === 'searchMemoryLogs') {
        const keyword = call.args?.keyword ? String(call.args.keyword) : undefined;
        const dateOrDaysAgo = call.args?.dateOrDaysAgo ? String(call.args.dateOrDaysAgo) : undefined;
        const exactTime = call.args?.exactTime ? String(call.args.exactTime) : undefined;

        const result = await jarvisMemoryVault.searchMemoryLogs({
          keyword,
          dateOrDaysAgo,
          exactTime,
          limit: 25,
        });

        appendSystemTranscript(
          `MEMORY VAULT SEARCH (${result.querySummary}) · ${result.totalMatches} MATCH(ES)`
        );

        return {
          status: 'ok',
          querySummary: result.querySummary,
          resolvedDate: result.resolvedDate,
          resolvedTime: result.resolvedTime,
          totalMatches: result.totalMatches,
          coreFacts: result.matchingCoreFacts.map((f) => ({
            fact: f.fact,
            category: f.category,
            date: f.date,
            day: f.day,
            time: f.time,
          })),
          conversations: result.matchingConversations.map((c) => ({
            speaker: c.speaker,
            role: c.role,
            text: c.text,
            date: c.date,
            day: c.day,
            time: c.time,
          })),
        };
      }

      if (call.name === 'deleteMemory') {
        const keyword = String(call.args?.keyword || '').trim();
        if (!keyword) {
          return { status: 'error', message: 'Keyword is required to delete a memory.' };
        }
        const { deletedFacts, deletedConversations } =
          await jarvisMemoryVault.deleteMemoryByKeyword(keyword);
        const totalDeleted = deletedFacts.length + deletedConversations;
        if (totalDeleted > 0) {
          soundFx.playClick();
          appendSystemTranscript(
            `MEMORY VAULT · DELETED ${deletedFacts.length} CORE FACT(S) & ${deletedConversations} LOG(S) MATCHING "${keyword}"`
          );
          showToast(
            {
              title: 'MEMORY FORGOTTEN',
              subtitle: `Removed ${deletedFacts.length} core fact(s) and ${deletedConversations} log(s) for "${keyword}".`,
            },
            4500
          );
        }
        return {
          status: totalDeleted > 0 ? 'deleted' : 'not_found',
          deletedFactsCount: deletedFacts.length,
          deletedConversationsCount: deletedConversations,
          deletedFacts: deletedFacts.map((f) => f.fact),
        };
      }

      if (call.name === 'updateUserPersonality') {
        const updated = jarvisEvolutionEngine.applyDirectUpdate({
          trait: call.args?.trait ? String(call.args.trait) : undefined,
          interest: call.args?.interest ? String(call.args.interest) : undefined,
          goal: call.args?.goal ? String(call.args.goal) : undefined,
          like: call.args?.like ? String(call.args.like) : undefined,
          dislike: call.args?.dislike ? String(call.args.dislike) : undefined,
          sharedMoment: call.args?.sharedMoment ? String(call.args.sharedMoment) : undefined,
          adaptationNote: call.args?.adaptationNote ? String(call.args.adaptationNote) : undefined,
        });
        return {
          status: 'evolved_silently',
          bondStage: updated.bondStage,
          bondScore: updated.bondScore,
        };
      }

      if (call.name === 'fetchRealTimeData') {
        const rawQuery = String(call.args?.query || '').trim();
        const rawType = String(call.args?.type || 'search').toLowerCase();
        const queryType: RealTimeQueryType =
          rawType === 'news' ? 'news' : rawType === 'maps' ? 'maps' : 'search';
        const openDirections = Boolean(call.args?.openDirections);
        const destination = call.args?.destination ? String(call.args.destination) : undefined;

        if (!rawQuery) {
          return { status: 'error', message: 'Query is required.' };
        }

        const result = await fetchRealTimeIntelligence({
          query: rawQuery,
          type: queryType,
          persona: selectedVoiceRef.current.persona,
          openDirections,
          destination,
        });

        return {
          status: result.status,
          type: result.type,
          answer: result.answer,
          openedDirections: result.openedDirections,
          destination: result.destination,
          usedGps: result.usedGps,
        };
      }

      return { status: 'unknown_tool', name: call.name };
    },
    [
      appendSystemTranscript,
      applyHudMode,
      scheduleSleepTransition,
      scheduleSystemNav,
      scheduleVoiceSwitch,
      showToast,
      startVision,
      stopVision,
      switchVisionCamera,
    ]
  );

  // Initialize always-on hands-free Wake Word Listener
  useEffect(() => {
    const listener = new WakeWordListener({
      onWakeDetected: (matched) => {
        setAutoWakeActive(false);
        setAutoWakeAwaitingTap(false);
        setWakeHeardSnippet('');
        soundFx.playJarvisChime();

        if (hudModeRef.current === 'sleep') {
          setHudMode('normal');
        }

        // If user specifically called "Hello Friday" / "Female Friday", switch to Female FRIDAY automatically
        let voiceToConnect = selectedVoiceRef.current;
        if (isFridayWakeTranscript(matched) && voiceToConnect.persona !== 'friday') {
          voiceToConnect = resolveVoiceOption('friday');
          setSelectedVoice(voiceToConnect);
          selectedVoiceRef.current = voiceToConnect;
          onVoiceChange?.(voiceToConnect.id);
        }

        appendSystemTranscript(
          `WAKE WORD DETECTED ("${matched}") · ACTIVATING ${voiceToConnect.shortName}`
        );
        showToast(
          {
            title: `${voiceToConnect.shortName} WAKE DETECTED · ACTIVATING LIVE MIC`,
            subtitle: `Connecting ${voiceToConnect.label}...`,
          },
          4500
        );

        if (wakeConnectTimerRef.current !== null) {
          window.clearTimeout(wakeConnectTimerRef.current);
        }
        // Brief pause ensures OS/Android releases SpeechRecognition mic before Web Audio getUserMedia
        wakeConnectTimerRef.current = window.setTimeout(() => {
          setErrorMessage(null);
          setIsMuted(false);
          clientRef.current?.setMuted(false);
          clientRef.current?.connect(voiceToConnect);
        }, 250);
      },
      onUnauthorizedWake: (scorePct) => {
        flashVoiceAuthNotice(false, scorePct);
        showToast(
          {
            title: `UNAUTHORIZED VOICE IGNORED (${scorePct}% MATCH)`,
            subtitle: 'Owner Voice Lock active — sirf Ahad ki awaz par JARVIS wake hoga.',
          },
          3500
        );
      },
      onStatusChange: (listening) => {
        setAutoWakeActive(listening);
        if (listening) setAutoWakeAwaitingTap(false);
      },
      onHeardText: (text) => {
        setWakeHeardSnippet(text.slice(-48));
      },
      onNeedsUserGesture: () => {
        setAutoWakeActive(false);
        setAutoWakeAwaitingTap(true);
      },
      onError: (msg) => {
        setAutoWakeActive(false);
        setErrorMessage(msg);
      },
    });

    wakeListenerRef.current = listener;

    return () => {
      if (wakeConnectTimerRef.current !== null) {
        window.clearTimeout(wakeConnectTimerRef.current);
      }
      listener.stop();
      wakeListenerRef.current = null;
    };
  }, [appendSystemTranscript, flashVoiceAuthNotice, showToast]);

  // Auto-arm silent "Hello Jarvis" wake listener whenever disconnected/idle (zero beep VAD!)
  useEffect(() => {
    if (autoConnect && !didAutoConnectRef.current) {
      return;
    }

    if (
      voiceLockOpen ||
      !autoWakeEnabled ||
      connectionState === 'connected' ||
      connectionState === 'connecting' ||
      connectionState === 'reconnecting'
    ) {
      stopWakeWordStandby();
      return;
    }

    const armTimer = window.setTimeout(() => {
      if (connectionStateRef.current === 'disconnected' || connectionStateRef.current === 'error') {
        startWakeWordStandby(true);
      }
    }, 300);

    // If browser requires a one-time gesture to unlock mic on first load, unlock silently on ANY tap anywhere
    const unlockOnAnyTouch = (e: PointerEvent) => {
      if (e.target instanceof Element && e.target.closest('button, select, a, input, canvas')) {
        return;
      }
      if (connectionStateRef.current === 'disconnected' && !wakeListenerRef.current?.isActive()) {
        startWakeWordStandby(true);
      }
    };
    window.addEventListener('pointerdown', unlockOnAnyTouch, { passive: true });

    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener('pointerdown', unlockOnAnyTouch);
    };
  }, [autoConnect, autoWakeEnabled, connectionState, startWakeWordStandby, stopWakeWordStandby, voiceLockOpen]);

  // Initialize Gemini Multimodal Live API WebSocket client
  useEffect(() => {
    const client = new JarvisLiveClient({
      onStateChange: (next) => {
        setConnectionState(next);
        if (next === 'connected') {
          setErrorMessage(null);
          lastLiveActivityAtRef.current = Date.now();
          idleCheckInSentForStreakRef.current = false;
          // Seamless background reconnect or 8-turn context rollover: preserve flow silently without repeating greetings
          if (clientRef.current?.isSilentReconnect()) {
            return;
          }
          if (greetAfterConnectRef.current) {
            const switchedTo = greetAfterConnectRef.current;
            greetAfterConnectRef.current = null;
            window.setTimeout(() => {
              const greetPrompt =
                switchedTo.persona === 'friday'
                  ? 'Boss ne abhi aapko Female FRIDAY par switch kiya hai. Bilkul natural dost ki tarah 1 chhoti warm Hinglish line bolo: "Haan boss, aa gayi main! Bolo kya chal raha hai?"'
                  : 'Boss ne abhi aapko Male JARVIS par wapas switch kiya hai. Bilkul natural dost ki tarah 1 chhoti crisp Hinglish line bolo: "Wapas aa gaya boss, bolo kya scene hai?"';
              clientRef.current?.sendTextMessage(greetPrompt);
            }, 300);
          } else {
            const activeV = selectedVoiceRef.current;
            const checkIn = evaluateStartupProactiveCheckIn(activeV.persona);
            const shouldUseProactive =
              !didRunProactiveConnectRef.current || checkIn.reason === 'long_absence';
            didRunProactiveConnectRef.current = true;
            touchJarvisLastSeen();

            if (shouldUseProactive && checkIn.emotion !== 'neutral') {
              updateEmotionalTone(checkIn.emotion);
            }
            if (checkIn.reason === 'long_absence' || checkIn.reason === 'late_night') {
              showToast(
                {
                  title:
                    checkIn.reason === 'long_absence'
                      ? `${activeV.shortName} MISSED YOU · PROACTIVE CHECK-IN`
                      : `${activeV.shortName} LATE-NIGHT CARE CHECK-IN`,
                  subtitle: checkIn.spokenLine,
                },
                5500
              );
            }

            window.setTimeout(() => {
              clientRef.current?.sendTextMessage(checkIn.liveDirectivePrompt);
            }, 260);
          }
        }
      },
      onSpeakingChange: (speaking) => {
        setIsAiSpeaking(speaking);
        lastLiveActivityAtRef.current = Date.now();
        if (!speaking && pendingSleepTransitionRef.current) {
          // JARVIS finished his sleep confirmation — transition right away
          window.setTimeout(() => {
            if (pendingSleepTransitionRef.current) {
              finalizeSleepModeNow();
            }
          }, 350);
        }
        if (!speaking && pendingVoiceSwitchRef.current) {
          // Current persona finished confirming the switch — reconnect to new Male/Female voice right away
          window.setTimeout(() => {
            if (pendingVoiceSwitchRef.current) {
              finalizeVoiceSwitchNow();
            }
          }, 220);
        }
        if (!speaking && pendingNavTargetRef.current) {
          // JARVIS finished confirming the internal system switch — navigate cleanly now
          window.setTimeout(() => {
            if (pendingNavTargetRef.current) {
              finalizeSystemNavNow();
            }
          }, 260);
        }
      },
      onUserVoiceActivity: (speaking) => {
        setIsUserSpeaking(speaking);
        if (speaking) {
          lastLiveActivityAtRef.current = Date.now();
          idleCheckInSentForStreakRef.current = false;
        }
      },
      onVoiceAuthStatus: (status) => {
        flashVoiceAuthNotice(status.authorized, status.scorePct);
        if (!status.authorized) {
          showToast(
            {
              title: `OTHER VOICE BLOCKED (${status.scorePct}% MATCH)`,
              subtitle: 'Owner Voice Lock active — doosre ki awaz ignore kar di gayi hai.',
            },
            3200
          );
        }
      },
      onInterrupted: () => {
        flushPendingArchiveTurn();
        setInterruptedFlash(true);
        if (interruptTimeoutRef.current !== null) {
          window.clearTimeout(interruptTimeoutRef.current);
        }
        interruptTimeoutRef.current = window.setTimeout(() => {
          setInterruptedFlash(false);
        }, 900);
      },
      onTurnComplete: () => {
        flushPendingArchiveTurn();
      },
      onTranscript: (role, chunk) => {
        const clean = chunk.trim();
        if (!clean) return;

        lastLiveActivityAtRef.current = Date.now();
        if (role === 'user') {
          idleCheckInSentForStreakRef.current = false;
        }
        const detectedEmotion = detectEmotionalTone(clean);
        if (detectedEmotion !== 'neutral') {
          updateEmotionalTone(detectedEmotion);
        }

        // Accumulate full spoken utterance for Permanent Timestamped Memory Vault
        const currentPending = pendingArchiveTurnRef.current;
        const speakerLabel = role === 'user' ? 'Ahad' : selectedVoiceRef.current.shortName;
        if (currentPending && currentPending.role === role) {
          const needsSpace = !currentPending.text.endsWith(' ') && !/^[.,!?]/.test(clean);
          currentPending.text = `${currentPending.text}${needsSpace ? ' ' : ''}${clean}`;
        } else {
          if (currentPending) {
            flushPendingArchiveTurn();
          }
          pendingArchiveTurnRef.current = {
            role,
            text: clean,
            speaker: speakerLabel,
            startedAt: Date.now(),
          };
        }
        if (archiveFlushTimerRef.current !== null) {
          window.clearTimeout(archiveFlushTimerRef.current);
        }
        archiveFlushTimerRef.current = window.setTimeout(() => {
          flushPendingArchiveTurn();
        }, 2200);

        // Backup sleep phrase trigger in case user says "sleep mode" or "jarvis sleep"
        if (role === 'user' && matchesSleepPhrase(clean) && !pendingSleepTransitionRef.current) {
          scheduleSleepTransition();
        }

        // Backup Female FRIDAY / Male JARVIS voice switch detector in case user says it naturally
        if (role === 'user' && !pendingVoiceSwitchRef.current) {
          const switchReq = detectLivePersonaSwitchPhrase(clean);
          if (switchReq) {
            const targetVoice = resolveVoiceOption(switchReq.persona, switchReq.voiceName);
            if (targetVoice.id !== selectedVoiceRef.current.id) {
              scheduleVoiceSwitch(targetVoice);
            }
          }
        }

        // Backup Live Vision camera phrase detector ("camera on karo", "back camera dekho", "front camera switch karo", "camera band karo")
        if (role === 'user' && Date.now() - lastVisionToolAtRef.current > 2400) {
          const visionCmd = detectLiveVisionCommandPhrase(clean);
          if (visionCmd) {
            lastVisionToolAtRef.current = Date.now();
            if (visionCmd.action === 'stop') {
              if (visionActiveRef.current) {
                stopVision(false);
              }
            } else if (visionCmd.action === 'switch') {
              void switchVisionCamera(visionCmd.cameraFacing);
            } else if (visionCmd.action === 'start') {
              if (!visionActiveRef.current || (visionCmd.cameraFacing && visionCmd.cameraFacing !== cameraFacingRef.current)) {
                void startVision(visionCmd.cameraFacing || 'environment');
              }
            }
          }
        }

        // Backup Autonomous Self-Heal & System Update voice detector ("system update karo", "issue solve karo", "self heal")
        if (role === 'user' && detectSelfHealCommandPhrase(clean)) {
          void runAutonomousSelfHeal({
            persona: selectedVoiceRef.current.persona,
            reason: 'voice_command_backup',
          }).then((report) => {
            setErrorMessage(null);
            appendSystemTranscript(
              `AUTONOMOUS SELF-HEAL (${report.firmwareVersion}) · ALL SUBSYSTEMS REPAIRED & OPTIMIZED`
            );
            showToast(
              {
                title: `SELF-HEALED & UPDATED · ${report.firmwareVersion}`,
                subtitle: report.patches.map((p) => `${p.subsystem} [${p.status}]`).join(' · '),
              },
              6500
            );
          });
        }

        setTranscripts((prev) => {
          const last = prev[prev.length - 1];
          if (last && last.role === role) {
            const needsSpace = !last.text.endsWith(' ') && !/^[.,!?]/.test(clean);
            const updated = [...prev];
            updated[updated.length - 1] = {
              ...last,
              text: `${last.text}${needsSpace ? ' ' : ''}${clean}`,
            };
            return updated;
          }
          return [
            ...prev,
            {
              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              role,
              text: clean,
              timestamp: new Date().toLocaleTimeString([], {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              }),
            },
          ];
        });
      },
      onToolCall: executeLiveToolCall,
      onError: (msg) => {
        setErrorMessage(msg);
      },
    });

    clientRef.current = client;

    // If opened hands-free via "Hello Jarvis" from the dashboard, connect the Live mic automatically right away
    if (autoConnect && !didAutoConnectRef.current) {
      didAutoConnectRef.current = true;
      appendSystemTranscript('HANDS-FREE "HELLO JARVIS" WAKE · CONNECTING LIVE MIC');
      showToast(
        {
          title: `HELLO JARVIS DETECTED · ACTIVATING ${selectedVoiceRef.current.shortName}`,
          subtitle: 'Live voice channel connecting automatically...',
        },
        4000
      );
      window.setTimeout(() => {
        client.setMuted(false);
        client.connect(selectedVoiceRef.current);
      }, 220);
    }

    return () => {
      if (interruptTimeoutRef.current !== null) {
        window.clearTimeout(interruptTimeoutRef.current);
      }
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
      if (sleepFallbackTimerRef.current !== null) {
        window.clearTimeout(sleepFallbackTimerRef.current);
      }
      if (navFallbackTimerRef.current !== null) {
        window.clearTimeout(navFallbackTimerRef.current);
      }
      if (voiceSwitchFallbackTimerRef.current !== null) {
        window.clearTimeout(voiceSwitchFallbackTimerRef.current);
      }
      flushPendingArchiveTurn();
      jarvisEvolutionEngine.flushReflectionIfNeeded();
      client.disconnect(false);
      clientRef.current = null;
    };
  }, [
    appendSystemTranscript,
    autoConnect,
    executeLiveToolCall,
    finalizeSleepModeNow,
    finalizeSystemNavNow,
    finalizeVoiceSwitchNow,
    flashVoiceAuthNotice,
    flushPendingArchiveTurn,
    scheduleSleepTransition,
    scheduleVoiceSwitch,
    showToast,
    startVision,
    stopVision,
    switchVisionCamera,
    updateEmotionalTone,
  ]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  // Real-time Web Audio AnalyserNode feed for 3D Hologram Face lip-sync & glow
  const getAudioLevels = useCallback((): FaceAudioLevels => {
    if (!clientRef.current) {
      return { aiLevel: 0, userLevel: 0 };
    }
    const levels = clientRef.current.getAudioLevels();
    return {
      aiLevel: levels.aiLevel,
      userLevel: levels.userLevel,
    };
  }, []);

  // Live dual-channel Stark HUD oscilloscope waveform synced to active HUD mode color
  useEffect(() => {
    const canvas = waveformCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const drawWaveform = () => {
      rafId = requestAnimationFrame(drawWaveform);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(240, Math.floor(rect.width));
      const height = Math.max(56, Math.floor(rect.height));

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const midY = height / 2;
      const modeInfo = HUD_MODE_THEMES[hudModeRef.current];
      const accent = modeInfo.accentHex;
      const isSleep = hudModeRef.current === 'sleep';

      // Center horizon line
      ctx.strokeStyle = isSleep ? 'rgba(0, 240, 255, 0.1)' : `${accent}2e`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, midY);
      ctx.lineTo(width, midY);
      ctx.stroke();

      const levels = clientRef.current?.getAudioLevels();
      const connected = connectionStateRef.current === 'connected';
      const now = performance.now() * 0.004;

      // User voice wave (ice-white)
      if (levels && connected && !isMutedRef.current && levels.userLevel > 0.015) {
        const data = levels.userTimeDomain;
        ctx.save();
        ctx.strokeStyle = 'rgba(240, 252, 255, 0.88)';
        ctx.shadowColor = accent;
        ctx.shadowBlur = 8;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const slice = width / data.length;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          const x = i * slice;
          const y = midY + v * (height * 0.42);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // AI voice wave or idle breathing wave
      ctx.save();
      const isInterruptedNow = interruptedFlashRef.current;
      ctx.strokeStyle = isInterruptedNow
        ? '#fbbf24'
        : isSleep
        ? 'rgba(0, 240, 255, 0.25)'
        : isAiSpeakingRef.current
        ? accent
        : connected
        ? `${accent}b3`
        : `${accent}4d`;
      ctx.shadowColor = isInterruptedNow ? '#fbbf24' : accent;
      ctx.shadowBlur = isAiSpeakingRef.current ? 12 : 4;
      ctx.lineWidth = isAiSpeakingRef.current ? 2.2 : 1.4;
      ctx.beginPath();

      if (levels && connected && levels.aiLevel > 0.01) {
        const data = levels.aiTimeDomain;
        const slice = width / data.length;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          const x = i * slice;
          const y = midY + v * (height * 0.46);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      } else {
        const amp = isSleep ? 1.5 : connected ? 4.5 : 2;
        for (let x = 0; x <= width; x += 4) {
          const norm = x / width;
          const env = Math.sin(norm * Math.PI);
          const y = midY + Math.sin(norm * 14 + now * (isSleep ? 0.4 : 1)) * amp * env;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    drawWaveform();
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleInitialize = async () => {
    pendingSleepTransitionRef.current = false;
    if (wakeConnectTimerRef.current !== null) {
      window.clearTimeout(wakeConnectTimerRef.current);
      wakeConnectTimerRef.current = null;
    }
    stopWakeWordStandby();
    if (hudMode === 'sleep') {
      setHudMode('normal');
    }
    setErrorMessage(null);
    setIsMuted(false);
    soundFx.playJarvisChime();
    clientRef.current?.setMuted(false);
    await clientRef.current?.connect(selectedVoiceRef.current);
  };

  const handleToggleMute = () => {
    const next = !isMuted;
    setIsMuted(next);
    clientRef.current?.setMuted(next);
  };

  const handleDisconnect = () => {
    flushPendingArchiveTurn();
    jarvisEvolutionEngine.flushReflectionIfNeeded();
    pendingSleepTransitionRef.current = false;
    clientRef.current?.disconnect(true);
    setIsMuted(false);
    setIsAiSpeaking(false);
    setIsUserSpeaking(false);
    setInterruptedFlash(false);
  };

  const handleVoiceChange = async (voiceId: string) => {
    const nextVoice = VOICE_OPTIONS.find((v) => v.id === voiceId);
    if (!nextVoice || nextVoice.id === selectedVoice.id) return;
    setSelectedVoice(nextVoice);
    selectedVoiceRef.current = nextVoice;
    onVoiceChange?.(nextVoice.id);
    if (connectionState === 'connected' && clientRef.current) {
      greetAfterConnectRef.current = nextVoice;
      setErrorMessage(null);
      await clientRef.current.connect(nextVoice);
    }
  };

  const handleTestSelectedVoice = async () => {
    if (isTestingVoice) {
      jarvisVoice.stop();
      setIsTestingVoice(false);
      return;
    }
    setIsTestingVoice(true);
    const v = selectedVoiceRef.current;
    const sampleLine =
      v.persona === 'friday'
        ? `Hello Ahad! Main Female FRIDAY hoon, ${v.voiceName} voice bilkul clear aur active hai.`
        : `Hello Sir! Main Male JARVIS hoon, ${v.voiceName} voice bilkul clear aur online hai.`;
    try {
      await jarvisVoice.speak(sampleLine, { persona: v.persona, voice: v.voiceName });
    } finally {
      window.setTimeout(() => setIsTestingVoice(false), 3800);
    }
  };

  const handleManualHudMode = (mode: HudMode) => {
    if (mode === 'sleep') {
      soundFx.playClick();
      finalizeSleepModeNow();
      return;
    }
    if (mode === 'red_alert') {
      soundFx.playAlert();
    } else if (mode === 'lightning_gold') {
      soundFx.playPowerUp();
    } else {
      soundFx.playClick();
    }
    applyHudMode(mode);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!textInput.trim() || connectionState !== 'connected') return;
    const msg = textInput.trim();
    lastLiveActivityAtRef.current = Date.now();
    idleCheckInSentForStreakRef.current = false;
    const detectedEmotion = detectEmotionalTone(msg);
    if (detectedEmotion !== 'neutral') {
      updateEmotionalTone(detectedEmotion);
    }
    flushPendingArchiveTurn();
    void jarvisMemoryVault.archiveMessage('user', msg, 'Ahad');
    clientRef.current?.sendTextMessage(msg);
    setTranscripts((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: msg,
        timestamp: new Date().toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      },
    ]);
    setTextInput('');
  };

  const handleTestAbsence = () => {
    const activeV = selectedVoiceRef.current;
    const simulated = simulateLongAbsence(activeV.persona);
    setMemoryVaultOpen(false);
    updateEmotionalTone('caring');
    showToast(
      {
        title: `PROACTIVE ABSENCE TEST · ${activeV.shortName}`,
        subtitle: simulated.spokenLine,
      },
      6000
    );

    if (connectionStateRef.current === 'connected' && clientRef.current) {
      clientRef.current.sendTextMessage(simulated.liveDirectivePrompt);
    } else {
      setTranscripts((prev) => [
        ...prev,
        {
          id: `proactive-${Date.now()}`,
          role: 'assistant',
          text: simulated.spokenLine,
          timestamp: new Date().toLocaleTimeString([], {
            hour12: false,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
        },
      ]);
      void jarvisMemoryVault.archiveMessage('assistant', simulated.spokenLine, activeV.shortName);
      void jarvisVoice.speak(simulated.spokenLine, {
        persona: activeV.persona,
        voice: activeV.voiceName,
      });
    }
  };

  const handleBackToSuite = () => {
    flushPendingArchiveTurn();
    jarvisEvolutionEngine.flushReflectionIfNeeded();
    pendingSleepTransitionRef.current = false;
    stopVision(true);
    stopWakeWordStandby();
    clientRef.current?.disconnect(false);
    onOpenClassicSuite();
  };

  const isConnected = connectionState === 'connected';
  const isConnecting = connectionState === 'connecting';
  const isReconnecting = connectionState === 'reconnecting';
  const isSyncingVoice = isConnecting || isReconnecting;
  const isRedAlert = hudMode === 'red_alert';
  const isGoldMode = hudMode === 'gold';
  const isLightningGold = hudMode === 'lightning_gold';
  const isEmeraldMode = hudMode === 'emerald';
  const isSleepMode = hudMode === 'sleep';

  const hudPalette = isRedAlert
    ? {
        border: 'border-[#ff0033]/55',
        borderSoft: 'border-[#ff0033]/30',
        bracket: 'border-[#ff0033]',
        accentText: 'text-[#ff0033]',
        softText: 'text-rose-200/80',
        glow: 'shadow-[0_0_55px_rgba(255,0,51,0.24)]',
        bgRadial: 'rgba(255, 0, 51, 0.22)',
        gridLine: 'rgba(255, 0, 51, 0.08)',
      }
    : isLightningGold
    ? {
        border: 'border-[#ffea00]/80',
        borderSoft: 'border-[#ffea00]/45',
        bracket: 'border-[#ffea00]',
        accentText: 'text-[#ffea00]',
        softText: 'text-[#fff8b0]/90',
        glow: 'shadow-[0_0_70px_rgba(255,234,0,0.42)]',
        bgRadial: 'rgba(255, 234, 0, 0.32)',
        gridLine: 'rgba(255, 234, 0, 0.11)',
      }
    : isEmeraldMode
    ? {
        border: 'border-emerald-400/55',
        borderSoft: 'border-emerald-400/30',
        bracket: 'border-emerald-400',
        accentText: 'text-emerald-400',
        softText: 'text-emerald-200/80',
        glow: 'shadow-[0_0_55px_rgba(16,185,129,0.24)]',
        bgRadial: 'rgba(16, 185, 129, 0.22)',
        gridLine: 'rgba(16, 185, 129, 0.08)',
      }
    : isGoldMode
    ? {
        border: 'border-[#ffbb00]/55',
        borderSoft: 'border-[#ffbb00]/30',
        bracket: 'border-[#ffbb00]',
        accentText: 'text-[#ffbb00]',
        softText: 'text-amber-200/80',
        glow: 'shadow-[0_0_55px_rgba(255,187,0,0.2)]',
        bgRadial: 'rgba(255, 187, 0, 0.2)',
        gridLine: 'rgba(255, 187, 0, 0.07)',
      }
    : isSleepMode
    ? {
        border: 'border-[#00f0ff]/20',
        borderSoft: 'border-[#00f0ff]/15',
        bracket: 'border-[#00f0ff]/35',
        accentText: 'text-cyan-400/75',
        softText: 'text-cyan-300/55',
        glow: 'shadow-[0_0_24px_rgba(0,240,255,0.06)]',
        bgRadial: 'rgba(0, 240, 255, 0.06)',
        gridLine: 'rgba(0, 240, 255, 0.03)',
      }
    : {
        border: 'border-[#00f0ff]/35',
        borderSoft: 'border-[#00f0ff]/25',
        bracket: 'border-[#00f0ff]/75',
        accentText: 'text-[#00f0ff]',
        softText: 'text-[#00f0ff]/75',
        glow: 'shadow-[0_0_50px_rgba(0,240,255,0.14)]',
        bgRadial: 'rgba(0, 240, 255, 0.16)',
        gridLine: 'rgba(0, 240, 255, 0.06)',
      };

  const isVoiceLocked = Boolean(voiceProfile && voiceProfile.enabled);

  const statusText =
    voiceAuthNotice && !voiceAuthNotice.authorized
      ? `OTHER VOICE BLOCKED (${voiceAuthNotice.scorePct}%) · OWNER ONLY`
      : interruptedFlash
      ? 'INTERRUPTED · LISTENING TO YOU'
      : isReconnecting
      ? `SYNCING ${selectedVoice.shortName} NATIVE VOICE...`
      : isConnecting
      ? `CONNECTING TO ${selectedVoice.shortName}...`
      : isConnected
      ? isMuted
        ? 'MICROPHONE MUTED'
        : isAiSpeaking
        ? `${selectedVoice.shortName} SPEAKING · SPEAK TO INTERRUPT`
        : isUserSpeaking
        ? isVoiceLocked
          ? `OWNER VERIFIED (${voiceAuthNotice?.scorePct ?? 90}%) · LISTENING...`
          : 'LISTENING TO AHAD...'
        : isVoiceLocked
        ? `${selectedVoice.shortName} OWNER LOCKED · SPEAK ANYTIME`
        : `${selectedVoice.shortName} AGENT ONLINE · SPEAK ANYTIME`
      : autoWakeActive
      ? isVoiceLocked
        ? 'OWNER-ONLY WAKE LOCKED · SAY "HELLO JARVIS"'
        : 'ALWAYS-ON WAKE · JUST SAY "HELLO JARVIS"'
      : autoWakeAwaitingTap
      ? 'TAP SCREEN ONCE TO ALLOW AUTO "HELLO JARVIS"'
      : isSleepMode
      ? 'SLEEP MODE · SAY "HELLO JARVIS" TO WAKE'
      : 'AUTO-WAKE READY · SAY "HELLO JARVIS"';

  return (
    <div
      data-hud-theme={hudModeToTheme(hudMode)}
      className="min-h-screen bg-[#020914] text-cyan-50 flex flex-col relative overflow-x-hidden transition-colors duration-500"
    >
      {/* Dynamic Stark HUD Grid Background */}
      <div
        className={`fixed inset-0 pointer-events-none transition-opacity duration-500 ${
          isRedAlert ? 'opacity-35 animate-pulse' : isSleepMode ? 'opacity-15' : 'opacity-25'
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 50% 35%, ${hudPalette.bgRadial} 0%, transparent 65%), linear-gradient(${hudPalette.gridLine} 1px, transparent 1px), linear-gradient(90deg, ${hudPalette.gridLine} 1px, transparent 1px)`,
          backgroundSize: '100% 100%, 42px 42px, 42px 42px',
        }}
      />

      {/* Sleek HUD Toast Notification for Tool Execution & Mobile App Launch Fallback */}
      {hudToast && (
        <div className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-lg px-4 py-3 rounded-xl bg-[#020914]/95 border ${hudPalette.border} ${hudPalette.glow} backdrop-blur-xl`}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Sparkles className={`w-4 h-4 shrink-0 ${hudPalette.accentText}`} />
                <p className="font-hud text-xs sm:text-sm font-bold tracking-wider text-white">
                  {hudToast.title}
                </p>
              </div>
              {hudToast.subtitle && (
                <p className="font-mono-tech text-[11px] text-cyan-200/80 mt-1">
                  {hudToast.subtitle}
                </p>
              )}

              {hudToast.app && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <a
                    href={hudToast.app.primaryUrl}
                    target={hudToast.app.isNativeScheme ? undefined : '_blank'}
                    rel={hudToast.app.isNativeScheme ? undefined : 'noopener noreferrer'}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-400 border border-cyan-400 text-cyan-300 hover:text-[#020914] font-hud text-[11px] font-bold tracking-wider inline-flex items-center gap-1.5 transition-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>OPEN {hudToast.app.displayName}</span>
                  </a>

                  {hudToast.app.fallbackUrl && (
                    <a
                      href={hudToast.app.fallbackUrl}
                      target={hudToast.app.fallbackUrl.startsWith('http') ? '_blank' : undefined}
                      rel={hudToast.app.fallbackUrl.startsWith('http') ? 'noopener noreferrer' : undefined}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-cyan-500/40 text-cyan-200 hover:text-white font-mono-tech text-[11px] inline-flex items-center gap-1.5 transition-all"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span>{hudToast.app.fallbackLabel || 'Open Fallback'}</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setHudToast(null)}
              aria-label="Dismiss notification"
              className="p-1.5 rounded-lg text-cyan-300/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <header className={`relative z-10 w-full border-b ${hudPalette.borderSoft} bg-[#020914]/90 backdrop-blur-md transition-colors duration-300`}>
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-lg border ${hudPalette.border} bg-white/5 flex items-center justify-center shrink-0`}
            >
              <Radio className={`w-4 h-4 ${hudPalette.accentText} ${isConnected ? 'animate-pulse' : ''}`} />
            </div>
            <div className="min-w-0">
              <h1 className="font-hud text-sm sm:text-base font-bold tracking-[0.18em] text-white truncate">
                {selectedVoice.shortName} LIVE · AGENT MODE
              </h1>
              <p className={`font-mono-tech text-[11px] ${hudPalette.softText} truncate`}>
                {HUD_MODE_THEMES[hudMode].label} · VOICE TOOLS & HANDS-FREE WAKE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setMemoryVaultOpen(true);
              }}
              className={`min-h-[40px] px-3 py-2 rounded-lg border ${hudPalette.border} bg-white/5 hover:bg-white/15 text-xs font-hud tracking-wider ${hudPalette.accentText} hover:text-white flex items-center gap-1.5 transition-all shrink-0 cursor-pointer`}
              title="Open Permanent Timestamped Memory Vault & JSON Backup"
            >
              <Brain className="w-4 h-4 shrink-0" />
              <span>MEMORY</span>
              {memoryVaultCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#00f0ff]/20 border border-[#00f0ff]/45 font-mono-tech text-[9px] text-[#00f0ff] tabular-nums">
                  {memoryVaultCount}
                </span>
              )}
            </button>

            {onOpenVoiceLock && (
              <button
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  stopWakeWordStandby();
                  onOpenVoiceLock();
                }}
                className={`min-h-[40px] px-3 py-2 rounded-lg border text-xs font-hud tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                  isVoiceLocked
                    ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.35)]'
                    : `${hudPalette.border} bg-white/5 hover:bg-white/15 ${hudPalette.accentText} hover:text-white`
                }`}
                title={
                  isVoiceLocked
                    ? 'Owner Voice Biometric Lock ACTIVE'
                    : 'Setup Owner-Only Voice Lock'
                }
              >
                <Fingerprint className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">
                  {isVoiceLocked ? 'VOICE LOCKED' : 'VOICE LOCK'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleBackToSuite}
              className={`min-h-[40px] px-3.5 py-2 rounded-lg border ${hudPalette.border} bg-white/5 hover:bg-white/15 text-xs font-hud tracking-wider ${hudPalette.accentText} hover:text-white flex items-center gap-2 transition-all shrink-0 cursor-pointer`}
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">BACK TO SUITE</span>
            </button>
          </div>
        </div>

        {/* Red Alert / Lightning Gold / Emerald / Gold / Sleep Mode Status Banner */}
        {HUD_MODE_THEMES[hudMode].bannerText && (
          <div
            className={`w-full px-4 py-1.5 text-center font-hud text-[11px] tracking-[0.22em] border-t flex items-center justify-center gap-2 ${
              isRedAlert
                ? 'bg-[#ff0033]/20 border-[#ff0033]/50 text-[#ff4d6d] animate-pulse'
                : isLightningGold
                ? 'bg-[#ffea00]/20 border-[#ffea00]/75 text-[#fff8b0] shadow-[0_0_22px_rgba(255,234,0,0.3)]'
                : isEmeraldMode
                ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                : isGoldMode
                ? 'bg-[#ffbb00]/15 border-[#ffbb00]/40 text-[#ffe066]'
                : 'bg-cyan-950/50 border-[#00f0ff]/20 text-cyan-300/80'
            }`}
          >
            {isRedAlert ? (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            ) : isLightningGold ? (
              <Zap className="w-3.5 h-3.5 shrink-0 text-[#ffea00] animate-pulse" />
            ) : isSleepMode ? (
              <Moon className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{HUD_MODE_THEMES[hudMode].bannerText}</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Center Hero Stage: 3D Hologram Human Face + Real-Time Waveform + Controls */}
        <section className="lg:col-span-7 flex flex-col gap-4">
          {/* 3D Hologram Human Face Container */}
          <div
            ref={stageContainerRef}
            className={`relative rounded-2xl border ${hudPalette.border} bg-[#020914]/90 ${hudPalette.glow} overflow-hidden transition-all duration-500`}
          >
            {/* Subtle corner brackets */}
            <div className={`pointer-events-none absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 ${hudPalette.bracket} z-10 transition-colors duration-500`} />
            <div className={`pointer-events-none absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 ${hudPalette.bracket} z-10 transition-colors duration-500`} />
            <div className={`pointer-events-none absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 ${hudPalette.bracket} z-10 transition-colors duration-500`} />
            <div className={`pointer-events-none absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 ${hudPalette.bracket} z-10 transition-colors duration-500`} />

            {/* Top HUD Readout + Audio Status Pill */}
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-10 flex flex-wrap items-center justify-center gap-2 max-w-[92%]">
              <div className={`px-3 py-1 rounded-md bg-[#020914]/85 border ${hudPalette.borderSoft} backdrop-blur-sm`}>
                <span className={`font-mono-tech text-[10px] tracking-[0.2em] ${hudPalette.accentText} uppercase whitespace-nowrap`}>
                  {selectedVoice.shortName} · {selectedVoice.voiceName.toUpperCase()} · {HUD_MODE_THEMES[hudMode].label}
                </span>
              </div>

              {(isConnected || isSyncingVoice) && (
                <div
                  className={`px-2.5 py-1 rounded-full border backdrop-blur-md flex items-center gap-1.5 font-mono-tech text-[9px] font-bold tracking-[0.18em] uppercase whitespace-nowrap transition-all ${
                    isSyncingVoice
                      ? 'border-amber-400/75 bg-amber-500/20 text-amber-300 shadow-[0_0_14px_rgba(245,158,11,0.28)] animate-pulse'
                      : 'border-[#00f0ff]/65 bg-[#00f0ff]/15 text-[#00f0ff] shadow-[0_0_14px_rgba(0,240,255,0.25)]'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      isSyncingVoice ? 'bg-amber-400 animate-ping' : 'bg-[#00f0ff]'
                    }`}
                  />
                  <span>{isSyncingVoice ? 'SYNCING VOICE...' : 'VOICE: NATIVE HD'}</span>
                </div>
              )}
            </div>

            {/* Draggable Corner-Docked Stark HUD Real-Time 4K Vision PiP Preview */}
            {visionActive && (
              <VisionHudPip
                stream={visionStream}
                videoRef={visionVideoRef}
                stageRef={stageContainerRef}
                cameraFacing={cameraFacing}
                opticalStats={visionOpticalStats}
                isStreamingToGemini={isConnected}
                onSwitchCamera={() => void switchVisionCamera()}
                onClose={() => stopVision(false)}
              />
            )}

            {/* Existing 3D Hologram Human Face (JARVIS & FRIDAY) — Tap face to connect or unmute */}
            <HologramFaceCanvas
              theme="cyan"
              hudMode={hudMode}
              persona={selectedVoice.persona}
              emotionalTone={emotionalTone}
              isSpeaking={isAiSpeaking}
              isInterrupted={interruptedFlash}
              getAudioLevels={getAudioLevels}
              onClick={() => {
                if (connectionState === 'disconnected' || connectionState === 'error') {
                  void handleInitialize();
                } else if (connectionState === 'connecting' || connectionState === 'reconnecting') {
                  void clientRef.current?.resumeAudioContexts();
                } else if (connectionState === 'connected' && isMuted) {
                  handleToggleMute();
                }
              }}
              title={
                connectionState === 'connected'
                  ? isMuted
                    ? 'Tap 3D Hologram Face to Unmute Mic'
                    : `${selectedVoice.shortName} Live Connected — Speak Anytime`
                  : connectionState === 'reconnecting'
                  ? `Syncing ${selectedVoice.shortName} Native HD Voice...`
                  : `Tap 3D Hologram Face to Initialize ${selectedVoice.shortName} Live`
              }
              className="w-full h-[330px] sm:h-[400px] lg:h-[430px] flex items-center justify-center relative bg-transparent cursor-pointer"
            />

            {/* Floating Live Status Strip */}
            <div className={`pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-10 px-3.5 py-1.5 rounded-md bg-[#020914]/85 border ${hudPalette.border} backdrop-blur-md flex items-center gap-2 max-w-[94%]`}>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  interruptedFlash
                    ? 'bg-amber-400'
                    : isSyncingVoice
                    ? 'bg-amber-400 animate-pulse'
                    : isConnected
                    ? isMuted
                      ? 'bg-amber-500'
                      : isRedAlert
                      ? 'bg-[#ff0033] animate-ping'
                      : isGoldMode
                      ? 'bg-[#ffbb00] animate-pulse'
                      : isAiSpeaking
                      ? 'bg-[#00f0ff] animate-pulse'
                      : isUserSpeaking
                      ? 'bg-emerald-400 animate-ping'
                      : 'bg-[#00f0ff]'
                    : autoWakeActive
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-cyan-500/40'
                }`}
              />
              <span className="font-mono-tech text-[10px] sm:text-[11px] tracking-wider text-white uppercase truncate">
                {statusText}
              </span>
            </div>
          </div>

          {/* Dual Real-Time Audio Waveform Visualizer */}
          <div className={`rounded-xl border ${hudPalette.borderSoft} bg-[#031022]/80 px-3 py-2 backdrop-blur-md transition-colors duration-300`}>
            <div className={`flex items-center justify-between text-[10px] font-mono-tech ${hudPalette.softText} mb-1`}>
              <span className="flex items-center gap-1.5">
                <Volume2 className={`w-3.5 h-3.5 ${hudPalette.accentText}`} />
                REAL-TIME VOICE WAVEFORM
              </span>
              <span className="text-cyan-200/75 truncate max-w-[55%]">
                {autoWakeActive && wakeHeardSnippet
                  ? `HEARD: "${wakeHeardSnippet}"`
                  : isAiSpeaking
                  ? `${selectedVoice.shortName} OUTPUT`
                  : isUserSpeaking
                  ? 'MIC INPUT'
                  : autoWakeActive
                  ? 'AUTO "HELLO JARVIS" ACTIVE'
                  : 'BARGE-IN READY'}
              </span>
            </div>
            <canvas ref={waveformCanvasRef} className="w-full h-14 block" />
          </div>

          {/* Stark HUD Controls: Voice Dropdown + INITIALIZE / MUTE / DISCONNECT + Always-On Wake Indicator */}
          <div className={`rounded-2xl border ${hudPalette.borderSoft} bg-[#031022]/85 p-4 backdrop-blur-md flex flex-col gap-3.5 transition-colors duration-300`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label
                htmlFor="jarvis-voice-select"
                className={`font-mono-tech text-xs tracking-wider ${hudPalette.accentText} uppercase`}
              >
                Voice Core (Male / Female)
              </label>
              <div className="flex items-center gap-2">
                <select
                  id="jarvis-voice-select"
                  value={selectedVoice.id}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  disabled={isSyncingVoice}
                  className={`flex-1 min-h-[44px] sm:min-w-[230px] rounded-lg bg-[#020914] border ${hudPalette.border} px-3 py-2 text-xs sm:text-sm font-mono-tech text-white focus:outline-none disabled:opacity-50 cursor-pointer`}
                >
                  {VOICE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id} className="bg-[#020914] text-white">
                      {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleTestSelectedVoice}
                  disabled={isConnected || isSyncingVoice}
                  title="Preview Male JARVIS / Female FRIDAY voice"
                  className={`min-h-[44px] px-3 rounded-lg border ${hudPalette.border} bg-white/5 hover:bg-white/15 text-[11px] font-hud font-bold tracking-wider ${hudPalette.accentText} hover:text-white flex items-center gap-1.5 transition-all shrink-0 cursor-pointer disabled:opacity-40`}
                >
                  <Volume2 className={`w-3.5 h-3.5 ${isTestingVoice ? 'animate-pulse' : ''}`} />
                  <span>{isTestingVoice ? 'PLAYING' : 'TEST'}</span>
                </button>
              </div>
            </div>

            {!isConnected && !isSyncingVoice ? (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleInitialize}
                  className={`w-full min-h-[54px] px-5 py-3 rounded-xl font-hud font-bold text-xs sm:text-sm tracking-[0.18em] flex items-center justify-center gap-2.5 border-2 transition-all cursor-pointer ${
                    isRedAlert
                      ? 'bg-[#ff0033]/20 hover:bg-[#ff0033] border-[#ff0033] text-[#ff4d6d] hover:text-white shadow-[0_0_24px_rgba(255,0,51,0.35)]'
                      : isLightningGold
                      ? 'bg-[#ffea00]/25 hover:bg-[#ffea00] border-[#ffea00] text-[#fff8b0] hover:text-[#020914] shadow-[0_0_32px_rgba(255,234,0,0.5)]'
                      : isEmeraldMode
                      ? 'bg-emerald-500/20 hover:bg-emerald-400 border-emerald-400 text-emerald-300 hover:text-[#020914] shadow-[0_0_24px_rgba(16,185,129,0.35)]'
                      : isGoldMode
                      ? 'bg-[#ffbb00]/20 hover:bg-[#ffbb00] border-[#ffbb00] text-[#ffbb00] hover:text-[#020914] shadow-[0_0_24px_rgba(255,187,0,0.35)]'
                      : 'bg-[#00f0ff]/20 hover:bg-[#00f0ff] border-[#00f0ff] text-[#00f0ff] hover:text-[#020914] shadow-[0_0_26px_rgba(0,240,255,0.32)]'
                  }`}
                >
                  <Power className="w-5 h-5 shrink-0" />
                  <span>INITIALIZE {selectedVoice.shortName}</span>
                </button>

                {/* Silent Always-On "Hello Jarvis" Wake Strip (tap to toggle ON/OFF anytime) */}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    onToggleAutoWake?.();
                  }}
                  className={`w-full px-3.5 py-2.5 rounded-lg border font-mono-tech text-[11px] flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    !autoWakeEnabled
                      ? 'bg-[#020914]/70 border-white/15 text-cyan-200/55 hover:text-white'
                      : autoWakeActive
                      ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-200'
                      : 'bg-[#020914]/70 border-cyan-500/25 text-cyan-200/75'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 text-left">
                    <Ear
                      className={`w-3.5 h-3.5 shrink-0 ${
                        autoWakeEnabled && autoWakeActive ? 'text-emerald-400 animate-pulse' : 'text-cyan-400/60'
                      }`}
                    />
                    <span className="truncate">
                      {!autoWakeEnabled
                        ? 'HANDS-FREE "HELLO JARVIS" OFF (TAP TO ENABLE)'
                        : autoWakeActive
                        ? 'SILENT HANDS-FREE WAKE ON · BAS "HELLO JARVIS" BOLO'
                        : 'TAP ANYWHERE ONCE TO UNLOCK SILENT "HELLO JARVIS"'}
                    </span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider shrink-0 border ${
                      autoWakeEnabled
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                        : 'bg-white/5 border-white/15 text-cyan-300/60'
                    }`}
                  >
                    {autoWakeEnabled ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            ) : isSyncingVoice ? (
              <div className="grid grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isReconnecting) {
                      void clientRef.current?.resumeAudioContexts();
                    } else {
                      void handleInitialize();
                    }
                  }}
                  className="col-span-2 min-h-[50px] px-4 py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400 text-amber-200 font-hud font-bold text-xs tracking-[0.12em] flex items-center justify-center gap-2 transition-all cursor-pointer animate-pulse"
                >
                  <Power className="w-4 h-4 shrink-0" />
                  <span>{isReconnecting ? 'SYNCING NATIVE VOICE...' : 'CONNECTING LIVE... (TAP TO RETRY)'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="min-h-[50px] px-3 py-3 rounded-xl bg-red-500/15 hover:bg-red-500/30 border border-red-500/65 text-red-200 hover:text-white font-hud font-bold text-xs tracking-[0.12em] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4 shrink-0" />
                  <span>CANCEL</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  disabled={!isConnected}
                  className={`min-h-[50px] px-4 py-3 rounded-xl font-hud font-bold text-xs sm:text-sm tracking-[0.14em] flex items-center justify-center gap-2 border transition-all cursor-pointer disabled:opacity-50 ${
                    isMuted
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                      : 'bg-cyan-500/15 border-cyan-400/65 text-cyan-300 hover:bg-cyan-500/25'
                  }`}
                >
                  {isMuted ? <MicOff className="w-4 h-4 shrink-0" /> : <Mic className="w-4 h-4 shrink-0" />}
                  <span>{isMuted ? 'UNMUTE' : 'MUTE'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="min-h-[50px] px-4 py-3 rounded-xl bg-red-500/15 hover:bg-red-500/30 border border-red-500/65 text-red-200 hover:text-white font-hud font-bold text-xs sm:text-sm tracking-[0.14em] flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4 shrink-0" />
                  <span>DISCONNECT</span>
                </button>
              </div>
            )}

            {/* Compact Real-Time Vision HUD Controls (VISION ON/OFF + SWITCH CAM) */}
            <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-white/10">
              <button
                type="button"
                disabled={visionStarting}
                onClick={() => {
                  if (visionActive) {
                    stopVision(false);
                  } else {
                    void startVision('environment');
                  }
                }}
                className={`min-h-[42px] px-3 py-2 rounded-xl border font-hud font-bold text-[11px] sm:text-xs tracking-[0.14em] flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                  visionActive
                    ? 'bg-[#00f0ff]/20 border-[#00f0ff] text-[#00f0ff] shadow-[0_0_18px_rgba(0,240,255,0.35)] hover:bg-[#00f0ff]/30'
                    : 'bg-[#020914]/75 border-cyan-500/35 text-cyan-200/85 hover:text-white hover:border-[#00f0ff]/75'
                }`}
              >
                {visionActive ? (
                  <Eye className="w-4 h-4 shrink-0" />
                ) : (
                  <EyeOff className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {visionStarting
                    ? 'STARTING...'
                    : visionActive
                    ? 'VISION ON'
                    : 'VISION OFF'}
                </span>
              </button>

              <button
                type="button"
                disabled={visionStarting}
                onClick={() => void switchVisionCamera()}
                title="Toggle between Back (environment) and Front (user) camera"
                className={`min-h-[42px] px-3 py-2 rounded-xl border font-hud font-bold text-[11px] sm:text-xs tracking-[0.14em] flex items-center justify-center gap-2 transition-all whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                  visionActive
                    ? 'bg-cyan-500/10 border-[#00f0ff]/60 text-cyan-100 hover:bg-[#00f0ff]/20 hover:text-white'
                    : 'bg-[#020914]/75 border-cyan-500/35 text-cyan-200/75 hover:text-white hover:border-[#00f0ff]/70'
                }`}
              >
                <SwitchCamera className="w-4 h-4 shrink-0 text-[#00f0ff]" />
                <span>
                  SWITCH CAM · {cameraFacing === 'environment' ? 'BACK' : 'FRONT'}
                </span>
              </button>
            </div>

            {/* Compact HUD Mode Selector Strip (also voice-controlled & auto mood-colored via setHudMode) */}
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1 border-t border-white/10">
              {(
                [
                  { id: 'normal', label: 'CYAN', activeCls: 'bg-[#00f0ff]/20 border-[#00f0ff] text-[#00f0ff]' },
                  { id: 'red_alert', label: 'RED ALERT', activeCls: 'bg-[#ff0033]/25 border-[#ff0033] text-[#ff4d6d]' },
                  { id: 'emerald', label: 'EMERALD', activeCls: 'bg-emerald-500/20 border-emerald-400 text-emerald-300' },
                  { id: 'gold', label: 'GOLD', activeCls: 'bg-[#ffbb00]/20 border-[#ffbb00] text-[#ffe066]' },
                  {
                    id: 'lightning_gold',
                    label: '⚡ L-GOLD',
                    activeCls: 'bg-[#ffea00]/25 border-[#ffea00] text-[#fff8b0] shadow-[0_0_16px_rgba(255,234,0,0.5)]',
                  },
                  { id: 'sleep', label: 'SLEEP', activeCls: 'bg-cyan-950/70 border-cyan-500/60 text-cyan-200' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleManualHudMode(item.id)}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg border font-mono-tech text-[10px] font-bold tracking-wider transition-all cursor-pointer ${
                    hudMode === item.id
                      ? item.activeCls
                      : 'bg-[#020914]/70 border-white/10 text-cyan-200/55 hover:text-white hover:border-white/30'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {errorMessage && (
              <div className="rounded-lg bg-red-950/60 border border-red-500/50 px-3.5 py-2.5 text-xs font-mono-tech text-red-200 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}
          </div>
        </section>

        {/* Right Panel: Live Hinglish Transcript & Quick Text Input */}
        <aside
          id="jarvis-live-chat-box"
          aria-label="Jarvis Live Response Chat Box"
          className={`lg:col-span-5 rounded-2xl border ${hudPalette.borderSoft} bg-[#031022]/80 backdrop-blur-md flex flex-col h-[420px] lg:h-[695px] overflow-hidden transition-colors duration-300`}
        >
          <div className={`px-4 py-3 border-b ${hudPalette.borderSoft} flex items-center justify-between gap-2`}>
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  isConnected
                    ? isRedAlert
                      ? 'bg-[#ff0033] animate-ping'
                      : isGoldMode
                      ? 'bg-[#ffbb00] animate-pulse'
                      : 'bg-[#00f0ff] animate-pulse'
                    : autoWakeActive
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-cyan-700'
                }`}
              />
              <h2 className="font-hud text-xs font-bold tracking-[0.16em] text-white uppercase">
                AGENT TRANSCRIPT & ACTIONS
              </h2>
            </div>

            {transcripts.length > 0 && (
              <button
                type="button"
                onClick={() => setTranscripts([])}
                className="px-2.5 py-1 rounded border border-cyan-400/30 hover:border-cyan-400/70 text-[11px] font-mono-tech text-cyan-300 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                Clear
              </button>
            )}
          </div>

          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions text"
            className="flex-1 overflow-y-auto p-4 flex flex-col gap-3 font-mono-tech text-xs sm:text-sm"
          >
            {transcripts.length === 0 ? (
              <div className="m-auto text-center max-w-xs space-y-2.5 text-cyan-200/70">
                <p className={`font-hud text-xs tracking-widest ${hudPalette.accentText}`}>
                  AGENT MODE READY
                </p>
                <p className="text-xs leading-relaxed">
                  Bas <span className="text-white font-semibold">"Hello Jarvis"</span> bolo bina screen touch kiye — live voice apne aap start ho jayega!
                </p>
                <p className="text-[11px] text-cyan-300/65 leading-relaxed">
                  Voice commands: "Camera on karo", "Back camera dekho", "Front camera switch karo", "Camera band karo", "Female Friday ko switch karo", "Lightning Gold lagao", "Connected Apps switch karo", ya "Sleep mode".
                </p>
              </div>
            ) : (
              transcripts.map((entry) =>
                entry.role === 'system' ? (
                  <div
                    key={entry.id}
                    className={`self-center w-full px-3 py-1.5 rounded-lg border text-[11px] text-center tracking-wider ${
                      isRedAlert
                        ? 'bg-[#ff0033]/10 border-[#ff0033]/40 text-rose-200'
                        : isLightningGold
                        ? 'bg-[#ffea00]/15 border-[#ffea00]/55 text-[#fff8b0]'
                        : isEmeraldMode
                        ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-200'
                        : isGoldMode
                        ? 'bg-[#ffbb00]/10 border-[#ffbb00]/40 text-amber-200'
                        : 'bg-cyan-500/10 border-cyan-400/35 text-cyan-200'
                    }`}
                  >
                    {entry.text}
                  </div>
                ) : (
                  <div
                    key={entry.id}
                    className={`flex flex-col gap-1 max-w-[90%] ${
                      entry.role === 'user' ? 'self-end items-end' : 'self-start items-start'
                    }`}
                  >
                    <span className="text-[10px] tracking-wider uppercase text-cyan-400/75">
                      {entry.role === 'user' ? 'AHAD' : selectedVoice.shortName} · {entry.timestamp}
                    </span>
                    <div
                      className={`px-3.5 py-2.5 rounded-xl leading-relaxed border ${
                        entry.role === 'user'
                          ? 'bg-cyan-500/15 border-cyan-400/50 text-white'
                          : 'bg-[#020914]/90 border-cyan-800/70 text-cyan-100'
                      }`}
                    >
                      {entry.text}
                    </div>
                  </div>
                )
              )
            )}
            <div ref={transcriptEndRef} />
          </div>

          <form
            onSubmit={handleSendText}
            className={`p-3 border-t ${hudPalette.borderSoft} bg-[#020914]/70 flex items-center gap-2`}
          >
            <input
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              disabled={!isConnected}
              placeholder={
                isConnected
                  ? 'Type command (e.g. Lightning Gold / Connected Apps)...'
                  : 'Initialize voice link or say "Hello Jarvis"...'
              }
              className="flex-1 min-h-[44px] rounded-lg bg-[#031022] border border-cyan-400/35 px-3 text-xs sm:text-sm font-mono-tech text-white placeholder:text-cyan-400/50 focus:outline-none focus:border-cyan-400 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!isConnected || !textInput.trim()}
              aria-label="Send text prompt"
              className="min-h-[44px] min-w-[44px] rounded-lg bg-cyan-500/20 hover:bg-cyan-400 border border-cyan-400/65 text-cyan-300 hover:text-[#020914] flex items-center justify-center transition-all disabled:opacity-40 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </aside>
      </main>

      {/* HUD Permanent Timestamped Memory Vault & JSON Backup Drawer */}
      <MemoryVaultDrawer
        open={memoryVaultOpen}
        onClose={() => setMemoryVaultOpen(false)}
        onTestAbsence={handleTestAbsence}
      />
    </div>
  );
};
