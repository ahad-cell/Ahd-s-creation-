/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { HeaderHud, LanguageMode } from './components/HeaderHud';
import { TelemetryPanel } from './components/TelemetryPanel';
import { RadarScanner } from './components/RadarScanner';
import { ConsoleTerminal } from './components/ConsoleTerminal';
import { ProtocolDeck } from './components/ProtocolDeck';
import { IntelLog } from './components/IntelLog';
import { DailyLifeHelper } from './components/DailyLifeHelper';
import { MemoryCore } from './components/MemoryCore';
import { VisualScanner } from './components/VisualScanner';
import { ThreeDimensionalAvatar } from './components/ThreeDimensionalAvatar';
import { AirGestureController } from './components/AirGestureController';
import { ConnectedAppsHub } from './components/ConnectedAppsHub';
import { JarvisLive } from './components/JarvisLive';
import { VoiceBiometricsModal } from './components/VoiceBiometricsModal';
import { JarvisChatBox } from './components/JarvisChatBox';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  ChatMessage,
  GroundingSource,
  SystemTelemetry,
  ThemeColor,
  StarkProtocol,
  MissionNote,
} from './types/jarvis';
import { soundFx, jarvisVoice } from './services/soundFx';
import { speechService } from './services/speechRecognition';
import { WakeWordListener, isFridayWakeTranscript } from './services/wakeWordListener';
import { OwnerVoiceProfile, voiceBiometrics } from './services/voiceBiometrics';
import {
  findVoiceOptionById,
  resolveVoiceOption,
} from './services/jarvisLiveClient';
import {
  SYSTEM_NAV_LABELS,
  SystemNavTarget,
  detectLivePersonaSwitchPhrase,
  normalizeSystemNavTarget,
  normalizeThemeColor,
  parseLocalSystemCommand,
  themeToHudMode,
} from './services/jarvisAgentTools';
import {
  getJarvisTimeGreeting,
  triggerJarvisStartupGreeting,
} from './services/jarvisGreeting';
import {
  getCurrentFirmwareVersion,
  getLastSelfHealReport,
  runAutonomousSelfHeal,
} from './services/selfHealingEngine';
import { jarvisMemoryVault } from './services/jarvisMemoryVault';
import { jarvisEvolutionEngine } from './services/jarvisEvolutionEngine';
import {
  detectExplicitMapsNavigationIntent,
  getSilentGpsCoords,
  getSilentGpsLocationString,
  startSilentGpsTracking,
  triggerGoogleMapsDirections,
} from './services/jarvisRealTimeService';
import {
  getInitialLastSeenSnapshot,
  simulateLongAbsence,
  touchJarvisLastSeen,
} from './services/jarvisCompanionEngine';
import {
  Shield,
  Layers,
  Radio,
  Terminal,
  FileText,
  Calendar,
  Brain,
  Camera,
  Sparkles,
  X,
} from 'lucide-react';

function createInitialMessages(): ChatMessage[] {
  const greeting = getJarvisTimeGreeting('Sir');
  return [
    {
      id: 'msg-welcome-1',
      sender: 'jarvis',
      text: greeting.consoleMessage,
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
      protocol: 'NORMAL',
    },
  ];
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = sessionStorage.getItem('jarvis_chat_history');
      if (saved) return JSON.parse(saved);
    } catch {}
    return createInitialMessages();
  });

  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isComputing, setIsComputing] = useState(false);
  const [theme, setTheme] = useState<ThemeColor>('cyan');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceSynthesisEnabled, setVoiceSynthesisEnabled] = useState(true);
  const [language, setLanguage] = useState<LanguageMode>('auto');
  const [airGestureEnabled, setAirGestureEnabled] = useState(false);
  const [viewMode, setViewMode] = useState<'suite' | 'live'>('suite');
  const [liveAutoConnect, setLiveAutoConnect] = useState(false);
  const [autoWakeEnabled, setAutoWakeEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jarvis_auto_wake_enabled');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [autoWakeListening, setAutoWakeListening] = useState(false);
  const suiteWakeRef = useRef<WakeWordListener | null>(null);
  const [activeTab, setActiveTab] = useState<'console' | 'daily_life' | 'vision' | 'memory' | 'protocols' | 'intel' | 'apps'>('console');
  const [autoMoodColor, setAutoMoodColor] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('jarvis_auto_mood_color');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [suitToast, setSuitToast] = useState<{ title: string; subtitle?: string } | null>(null);
  const suitToastTimerRef = useRef<number | null>(null);
  const [voiceLockOpen, setVoiceLockOpen] = useState(false);
  const [voiceProfile, setVoiceProfile] = useState<OwnerVoiceProfile | null>(() =>
    voiceBiometrics.getProfile()
  );
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(() => {
    try {
      return localStorage.getItem('jarvis_selected_voice_id') || 'jarvis-fenrir';
    } catch {
      return 'jarvis-fenrir';
    }
  });
  const activeVoice = findVoiceOptionById(selectedVoiceId);

  useEffect(() => {
    jarvisVoice.setPersonaVoice(activeVoice.persona, activeVoice.voiceName);
    try {
      localStorage.setItem('jarvis_selected_voice_id', activeVoice.id);
    } catch {}
  }, [activeVoice.id, activeVoice.persona, activeVoice.voiceName]);

  useEffect(() => {
    return voiceBiometrics.subscribe((next) => setVoiceProfile(next));
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('jarvis_auto_wake_enabled', String(autoWakeEnabled));
    } catch {}
  }, [autoWakeEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem('jarvis_auto_mood_color', String(autoMoodColor));
    } catch {}
  }, [autoMoodColor]);

  useEffect(() => {
    return () => {
      if (suitToastTimerRef.current !== null) {
        window.clearTimeout(suitToastTimerRef.current);
      }
    };
  }, []);

  const showSuitToast = (title: string, subtitle?: string, durationMs = 4200) => {
    if (suitToastTimerRef.current !== null) {
      window.clearTimeout(suitToastTimerRef.current);
    }
    setSuitToast({ title, subtitle });
    suitToastTimerRef.current = window.setTimeout(() => {
      setSuitToast(null);
    }, durationMs);
  };

  const getThemeDisplayLabel = (t: ThemeColor): string => {
    switch (t) {
      case 'crimson':
        return 'MARK IV CRIMSON';
      case 'emerald':
        return 'STEALTH EMERALD';
      case 'amber':
        return 'QUANTUM GOLD';
      case 'lightning_gold':
        return '⚡ LIGHTNING GOLD';
      default:
        return 'STARK ARC CYAN';
    }
  };

  const applyThemeWithFx = (nextTheme: ThemeColor, subtitle?: string) => {
    setTheme(nextTheme);
    if (nextTheme === 'lightning_gold') {
      soundFx.playPowerUp();
    } else if (nextTheme === 'crimson') {
      soundFx.playAlert();
    } else {
      soundFx.playConfirm();
    }
    if (subtitle) {
      showSuitToast(`HUD COLOR -> ${getThemeDisplayLabel(nextTheme)}`, subtitle, 3800);
    }
  };
  const [longTermMemory, setLongTermMemory] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('jarvis_stark_long_term_memory_v1');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      'User is testing J.A.R.V.I.S. AI assistant with multi-language support (Hindi, Urdu, English, Hinglish).',
      'System is powered by Gemini neural cores with Mark LXXXV armor diagnostics.',
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem('jarvis_stark_long_term_memory_v1', JSON.stringify(longTermMemory));
    } catch {}
  }, [longTermMemory]);

  const [telemetry, setTelemetry] = useState<SystemTelemetry>({
    coreTempK: 318,
    reactorOutputGigaWatts: 3.45,
    shieldIntegrityPct: 99.4,
    synapticLoadPct: 38,
    quantumBandwidthGbps: 120,
    defenseStatus: 'SECURE',
    currentProtocol: 'NORMAL',
    satelliteUplink: true,
  });

  const [firmwareVersion, setFirmwareVersion] = useState<string>(() => getCurrentFirmwareVersion());
  const [lastHealTime, setLastHealTime] = useState<string | undefined>(
    () => getLastSelfHealReport()?.timestamp
  );

  // Autonomous Background Self-Healing Watchdog (auto-recovers audio cooldowns, storage integrity & network reconnection)
  useEffect(() => {
    const runSilentWatchdog = async (reason: string) => {
      const report = await runAutonomousSelfHeal({
        silent: true,
        reason,
        persona: activeVoice.persona,
      });
      setFirmwareVersion(report.firmwareVersion);
      setLastHealTime(report.timestamp);
    };

    const handleNetworkOnline = () => {
      void runSilentWatchdog('network_reconnected');
    };

    window.addEventListener('online', handleNetworkOnline);
    const watchdogInterval = window.setInterval(() => {
      jarvisVoice.resetCooldownAndUnlock();
    }, 45000);

    return () => {
      window.removeEventListener('online', handleNetworkOnline);
      window.clearInterval(watchdogInterval);
    };
  }, [activeVoice.persona]);

  const [userLocation, setUserLocation] = useState<string>(() => getSilentGpsLocationString());

  useEffect(() => {
    startSilentGpsTracking();
    void getSilentGpsCoords(5000).then((coords) => {
      if (coords) {
        setUserLocation(`Lat: ${coords.latitude.toFixed(5)}, Lon: ${coords.longitude.toFixed(5)}`);
      }
    });
  }, []);

  // Save messages to session storage
  useEffect(() => {
    try {
      sessionStorage.setItem('jarvis_chat_history', JSON.stringify(messages));
    } catch {}
  }, [messages]);

  // Subscribe to voice synthesizer state (reactive Arc Reactor equalizer)
  useEffect(() => {
    const unsubscribe = jarvisVoice.subscribe((speaking) => {
      setIsSpeaking(speaking);
    });
    return () => unsubscribe();
  }, []);

  // Snapshot prior jarvis_last_seen once, then save heartbeat every minute while app is active
  useEffect(() => {
    getInitialLastSeenSnapshot();
    // Wait briefly so startup absence checks read the prior timestamp before updating
    const initialWriteTimer = window.setTimeout(() => {
      touchJarvisLastSeen();
    }, 3500);
    const heartbeatInterval = window.setInterval(() => {
      touchJarvisLastSeen();
    }, 60 * 1000);
    const handleBeforeUnload = () => {
      touchJarvisLastSeen();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearTimeout(initialWriteTimer);
      window.clearInterval(heartbeatInterval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // Trigger natural companion startup check-in (long absence >5h, late night, or casual warm greeting)
  useEffect(() => {
    const cleanup = triggerJarvisStartupGreeting({
      userName: 'Boss',
      persona: activeVoice.persona,
      speakEnabled: voiceSynthesisEnabled,
      onDisplay: (payload) => {
        showSuitToast(payload.headline.toUpperCase(), payload.subtitle, 5200);
      },
      onSpeak: (text) => {
        if (voiceSynthesisEnabled) {
          jarvisVoice.speak(text, {
            persona: activeVoice.persona,
            voice: activeVoice.voiceName,
          });
        }
      },
    });
    return cleanup;
    // Run once when the page loads
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Silent always-on "Hello Jarvis" hands-free wake-word listener while on classic dashboard
  useEffect(() => {
    if (!autoWakeEnabled || viewMode !== 'suite' || isListening || isSpeaking || voiceLockOpen) {
      suiteWakeRef.current?.stop();
      setAutoWakeListening(false);
      return;
    }

    let cancelled = false;
    let gestureRetryAttached = false;

    const detachGestureRetry = () => {
      if (!gestureRetryAttached) return;
      gestureRetryAttached = false;
      window.removeEventListener('pointerdown', retryOnFirstGesture);
      window.removeEventListener('keydown', retryOnFirstGesture);
    };

    const retryOnFirstGesture = () => {
      detachGestureRetry();
      if (!cancelled) {
        suiteWakeRef.current?.start();
      }
    };

    const attachGestureRetry = () => {
      if (gestureRetryAttached || cancelled) return;
      gestureRetryAttached = true;
      window.addEventListener('pointerdown', retryOnFirstGesture, { once: true, passive: true });
      window.addEventListener('keydown', retryOnFirstGesture, { once: true, passive: true });
    };

    const listener = new WakeWordListener({
      onWakeDetected: (matched) => {
        if (cancelled) return;
        detachGestureRetry();
        setAutoWakeListening(false);
        soundFx.playJarvisChime();
        jarvisVoice.stop();
        speechService.stopListening();
        setIsListening(false);
        if (isFridayWakeTranscript(matched)) {
          setSelectedVoiceId(resolveVoiceOption('friday').id);
        }
        setLiveAutoConnect(true);
        setViewMode('live');
      },
      onUnauthorizedWake: (scorePct) => {
        if (cancelled) return;
        showSuitToast(
          `UNAUTHORIZED VOICE IGNORED (${scorePct}%)`,
          'Owner Voice Lock active — sirf Ahad ki awaz par JARVIS wake hoga.',
          3600
        );
      },
      onStatusChange: (listening) => {
        if (!cancelled) setAutoWakeListening(listening);
      },
      onNeedsUserGesture: () => {
        if (!cancelled) {
          setAutoWakeListening(false);
          attachGestureRetry();
        }
      },
    });

    suiteWakeRef.current = listener;
    const started = listener.start();
    if (!started) {
      attachGestureRetry();
    }

    return () => {
      cancelled = true;
      detachGestureRetry();
      listener.stop();
      suiteWakeRef.current = null;
    };
  }, [autoWakeEnabled, viewMode, isListening, isSpeaking, voiceLockOpen]);

  // Micro-fluctuations in telemetry for dynamic living HUD
  useEffect(() => {
    const timer = setInterval(() => {
      setTelemetry((prev) => {
        const deltaTemp = (Math.random() - 0.5) * 1.5;
        const deltaOutput = (Math.random() - 0.5) * 0.08;
        const deltaLoad = (Math.random() - 0.5) * 4;

        return {
          ...prev,
          coreTempK: Math.round(Math.max(300, Math.min(390, prev.coreTempK + deltaTemp))),
          reactorOutputGigaWatts: Number(
            Math.max(2.8, Math.min(5.2, prev.reactorOutputGigaWatts + deltaOutput)).toFixed(2)
          ),
          synapticLoadPct: Math.round(Math.max(20, Math.min(85, prev.synapticLoadPct + deltaLoad))),
        };
      });
    }, 3000);

    return () => clearInterval(timer);
  }, []);

  // Execute any internal JARVIS tab, icon, or subsystem switch command
  const executeSystemNavigation = (target: SystemNavTarget) => {
    const label = SYSTEM_NAV_LABELS[target];

    switch (target) {
      case 'console':
      case 'daily_life':
      case 'protocols':
      case 'intel':
      case 'memory':
      case 'vision':
      case 'apps':
        setViewMode('suite');
        setActiveTab(target);
        soundFx.playConfirm();
        showSuitToast(`SWITCHED TO ${label}`, 'Internal JARVIS subsystem active.');
        return;

      case 'main_suit':
        setLiveAutoConnect(false);
        setViewMode('suite');
        soundFx.playConfirm();
        showSuitToast('MAIN STARK SUIT ACTIVE', 'Returned to full dashboard control.');
        return;

      case 'live':
        soundFx.playPowerUp();
        suiteWakeRef.current?.stop();
        jarvisVoice.stop();
        speechService.stopListening();
        setIsListening(false);
        setLiveAutoConnect(true);
        setViewMode('live');
        return;

      case 'switch_friday': {
        const fridayVoice = resolveVoiceOption('friday');
        setSelectedVoiceId(fridayVoice.id);
        jarvisVoice.setPersonaVoice('friday', fridayVoice.voiceName);
        soundFx.playJarvisChime();
        showSuitToast(
          `FEMALE FRIDAY ACTIVE (${fridayVoice.voiceName.toUpperCase()})`,
          'Switched voice & persona to Female F.R.I.D.A.Y.',
          4200
        );
        if (voiceSynthesisEnabled && viewMode === 'suite') {
          jarvisVoice.speak(
            'Hello Ahad, main FRIDAY bol rahi hoon. Ab main aapke saath online hoon, bataiye kya karna hai?',
            { persona: 'friday', voice: fridayVoice.voiceName }
          );
        }
        return;
      }

      case 'switch_jarvis': {
        const jarvisOpt = resolveVoiceOption('jarvis');
        setSelectedVoiceId(jarvisOpt.id);
        jarvisVoice.setPersonaVoice('jarvis', jarvisOpt.voiceName);
        soundFx.playJarvisChime();
        showSuitToast(
          `MALE JARVIS ACTIVE (${jarvisOpt.voiceName.toUpperCase()})`,
          'Switched voice & persona back to Male J.A.R.V.I.S.',
          4200
        );
        if (voiceSynthesisEnabled && viewMode === 'suite') {
          jarvisVoice.speak(
            'Main JARVIS wapas online hoon, Sir. Bataiye ab kya command hai?',
            { persona: 'jarvis', voice: jarvisOpt.voiceName }
          );
        }
        return;
      }

      case 'air_gesture_on':
        setAirGestureEnabled(true);
        soundFx.playPowerUp();
        showSuitToast('AIR GESTURE MOUSE ACTIVATED', 'Hand tracking control online.');
        return;

      case 'air_gesture_off':
        setAirGestureEnabled(false);
        soundFx.playClick();
        showSuitToast('AIR GESTURE MOUSE DEACTIVATED', 'Hand tracking stopped.');
        return;

      case 'sound_on':
        setSoundEnabled(true);
        soundFx.setMuted(false);
        soundFx.playConfirm();
        showSuitToast('HUD SOUND FX ENABLED');
        return;

      case 'sound_off':
        setSoundEnabled(false);
        soundFx.setMuted(true);
        showSuitToast('HUD SOUND FX MUTED');
        return;

      case 'voice_on':
        setVoiceSynthesisEnabled(true);
        soundFx.playConfirm();
        showSuitToast('JARVIS VOICE OUTPUT ENABLED');
        return;

      case 'voice_off':
        setVoiceSynthesisEnabled(false);
        jarvisVoice.stop();
        soundFx.playClick();
        showSuitToast('JARVIS VOICE OUTPUT MUTED');
        return;

      case 'diagnostics':
        setViewMode('suite');
        setActiveTab('console');
        showSuitToast('SYSTEM DIAGNOSTICS COMPLETE', 'Mark LXXXV core telemetry nominal (100% integrity).');
        setTelemetry((prev) => ({
          ...prev,
          shieldIntegrityPct: 100,
          defenseStatus: 'SECURE',
          synapticLoadPct: 24,
          coreTempK: 314,
        }));
        return;

      case 'self_heal':
        setViewMode('suite');
        setActiveTab('console');
        void handleRunSelfHeal(true);
        return;

      case 'reset_session':
        handleResetSession();
        showSuitToast('SESSION RESET COMPLETE', 'Console memory cleared.');
        return;
    }
  };

  // Send message to backend Gemini proxy
  const handleSendMessage = async (userPrompt: string) => {
    if (!userPrompt.trim()) return;

    soundFx.playClick();

    // Open Owner Voice Biometric Lock directly if requested by voice/chat
    if (
      /\b(voice\s*lock|voice\s*biometric|owner\s*voice|meri\s*awaz\s*(register|save|record|lock)|apni\s*awaz\s*(register|save|record|lock))\b/i.test(
        userPrompt
      )
    ) {
      const nowTime = new Date().toLocaleTimeString([], { hour12: false });
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          sender: 'user',
          text: userPrompt,
          timestamp: nowTime,
        },
        {
          id: `msg-${Date.now() + 1}`,
          sender: 'jarvis',
          text: 'Opening Owner Voice Biometric Lock now, Sir. Record 3 short samples to lock JARVIS exclusively to your voice.',
          timestamp: nowTime,
          persona: activeVoice.persona,
          commandLabel: 'Voice Lock',
        },
      ]);
      setVoiceLockOpen(true);
      showSuitToast('OPENING OWNER VOICE LOCK', 'Record 3 voice samples to lock JARVIS to your voice.');
      return;
    }

    // Instant deterministic execution for explicit HUD color & internal JARVIS system commands
    const localCmd = parseLocalSystemCommand(userPrompt);
    let handledNavLocally = false;
    let handledThemeLocally = false;

    if (localCmd.theme) {
      applyThemeWithFx(localCmd.theme, 'Main Suit & 3D Hologram synchronized.');
      handledThemeLocally = true;
    }

    // Check if user requested a specific Male/Female voice persona switch directly
    const explicitPersonaSwitch = detectLivePersonaSwitchPhrase(userPrompt);
    let nextActivePersona = activeVoice.persona;
    let nextActiveVoiceName = activeVoice.voiceName;

    if (explicitPersonaSwitch) {
      const targetVoice = resolveVoiceOption(
        explicitPersonaSwitch.persona,
        explicitPersonaSwitch.voiceName
      );
      setSelectedVoiceId(targetVoice.id);
      jarvisVoice.setPersonaVoice(targetVoice.persona, targetVoice.voiceName);
      nextActivePersona = targetVoice.persona;
      nextActiveVoiceName = targetVoice.voiceName;
    }

    if (localCmd.nav) {
      handledNavLocally = true;
      if (localCmd.nav === 'switch_friday' || localCmd.nav === 'switch_jarvis') {
        const targetVoice = resolveVoiceOption(
          explicitPersonaSwitch?.persona || (localCmd.nav === 'switch_friday' ? 'friday' : 'jarvis'),
          explicitPersonaSwitch?.voiceName
        );
        setSelectedVoiceId(targetVoice.id);
        jarvisVoice.setPersonaVoice(targetVoice.persona, targetVoice.voiceName);
        soundFx.playJarvisChime();
        showSuitToast(
          `${targetVoice.gender.toUpperCase()} ${targetVoice.shortName} ACTIVE (${targetVoice.voiceName.toUpperCase()})`,
          `Voice & persona switched to ${targetVoice.label}.`,
          4200
        );
        const switchReply =
          targetVoice.persona === 'friday'
            ? `Hello Ahad! Main Female FRIDAY (${targetVoice.voiceName}) bol rahi hoon. Ab main aapki har command ke liye online hoon, bataiye kya karna hai?`
            : `Main Male JARVIS (${targetVoice.voiceName}) wapas online hoon, Sir. Bataiye ab kya command hai?`;
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}`,
            sender: 'user',
            text: userPrompt,
            timestamp: new Date().toLocaleTimeString([], { hour12: false }),
          },
          {
            id: `msg-${Date.now() + 1}`,
            sender: 'jarvis',
            text: switchReply,
            timestamp: new Date().toLocaleTimeString([], { hour12: false }),
            protocol: telemetry.currentProtocol,
            persona: targetVoice.persona,
            commandLabel: `Voice Switch (${targetVoice.shortName})`,
          },
        ]);
        if (voiceSynthesisEnabled) {
          jarvisVoice.speak(switchReply, {
            persona: targetVoice.persona,
            voice: targetVoice.voiceName,
          });
        }
        return;
      }

      if (localCmd.nav === 'self_heal') {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}`,
            sender: 'user',
            text: userPrompt,
            timestamp: new Date().toLocaleTimeString([], { hour12: false }),
          },
        ]);
        await handleRunSelfHeal(true);
        return;
      }

      if (localCmd.nav === 'diagnostics') {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-${Date.now()}`,
            sender: 'user',
            text: userPrompt,
            timestamp: new Date().toLocaleTimeString([], { hour12: false }),
          },
        ]);
        await handleRunDiagnostics();
        return;
      }

      executeSystemNavigation(localCmd.nav);
      if (localCmd.nav === 'live' || localCmd.nav === 'reset_session') {
        return;
      }
    }

    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      sender: 'user',
      text: userPrompt,
      timestamp: new Date().toLocaleTimeString([], { hour12: false }),
    };

    setMessages((prev) => [...prev, userMsg]);
    void jarvisMemoryVault.archiveMessage('user', userPrompt, 'Ahad');
    setIsComputing(true);

    try {
      // Map chat history for context (expanded to 30 turns for powerful memory)
      const historyPayload = messages.slice(-30).map((m) => ({
        role: m.sender === 'user' ? 'user' : 'model',
        text: m.text,
      }));
      const silentCoords = await getSilentGpsCoords(900);
      const effectiveLocation = silentCoords
        ? `Lat: ${silentCoords.latitude.toFixed(5)}, Lon: ${silentCoords.longitude.toFixed(5)}`
        : userLocation;

      const requestBody = JSON.stringify({
        message: userPrompt,
        history: historyPayload,
        protocol: telemetry.currentProtocol,
        language: language,
        longTermMemory: longTermMemory,
        userLocation: effectiveLocation,
        gpsCoords: silentCoords
          ? { latitude: silentCoords.latitude, longitude: silentCoords.longitude }
          : null,
        persona: nextActivePersona,
        evolutionContext: jarvisEvolutionEngine.buildEvolutionContext(),
      });

      let res: Response | null = null;
      let lastFetchErr: unknown = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 25000);
        try {
          res = await fetch('/api/jarvis/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: requestBody,
            signal: controller.signal,
          });
          window.clearTimeout(timeoutId);
          if (res.ok || res.status < 500) break;
          if (attempt === 0) {
            await new Promise((r) => window.setTimeout(r, 700));
          }
        } catch (err) {
          window.clearTimeout(timeoutId);
          lastFetchErr = err;
          if (attempt === 0) {
            await new Promise((r) => window.setTimeout(r, 850));
          }
        }
      }

      if (!res) {
        throw lastFetchErr || new Error('Network connection unavailable');
      }

      let replyText = '';
      let sources: GroundingSource[] = [];
      let hudAction: { mood?: string | null; theme?: string | null; nav?: string | null } | null = null;
      const contentType = res.headers.get('content-type') || '';

      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }

      if (contentType.includes('application/json')) {
        const data = await res.json().catch(() => null);
        if (
          data?.gmpQuotaExceeded === true ||
          data?.error?.status === 'RESOURCE_EXHAUSTED'
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        replyText =
          (typeof data?.reply === 'string' && data.reply) ||
          'Sir, server se koi valid jawab nahi mila. Kripya dobara try karein.';
        if (Array.isArray(data?.sources)) {
          sources = data.sources;
        }
        if (data?.hudAction && typeof data.hudAction === 'object') {
          hudAction = data.hudAction;
        }
      } else {
        const htmlText = await res.text();
        console.warn('Non-JSON response from server:', htmlText.slice(0, 100));
        replyText =
          'Sir, server se unexpected response mila hai, isliye main is sawal ka verified jawab nahi de saka. Kripya dobara try karein.';
      }

      const jarvisMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        sender: 'jarvis',
        text: replyText,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        protocol: telemetry.currentProtocol,
        persona: nextActivePersona,
        commandLabel: localCmd.nav
          ? SYSTEM_NAV_LABELS[localCmd.nav]
          : localCmd.theme
          ? `HUD Theme (${getThemeDisplayLabel(localCmd.theme)})`
          : undefined,
        sources: sources.length > 0 ? sources : undefined,
      };

      setMessages((prev) => [...prev, jarvisMsg]);
      void jarvisMemoryVault.archiveMessage(
        'assistant',
        replyText,
        nextActivePersona === 'friday' ? 'FRIDAY' : 'JARVIS'
      );
      soundFx.playConfirm();

      // Apply AI-detected internal navigation, explicit HUD theme, or dynamic response-mood HUD color
      if (hudAction) {
        if (!handledThemeLocally && hudAction.theme) {
          const explicitTheme = normalizeThemeColor(hudAction.theme);
          if (explicitTheme) {
            applyThemeWithFx(explicitTheme, 'HUD theme updated by JARVIS.');
            handledThemeLocally = true;
          }
        } else if (!handledThemeLocally && autoMoodColor && hudAction.mood) {
          const moodTheme = normalizeThemeColor(hudAction.mood);
          if (moodTheme && moodTheme !== theme) {
            setTheme(moodTheme);
            showSuitToast(
              `ADAPTIVE MOOD HUD · ${getThemeDisplayLabel(moodTheme)}`,
              'HUD color auto-synced with JARVIS response tone.',
              3200
            );
          }
        }

        if (!handledNavLocally && hudAction.nav) {
          const aiNavTarget = normalizeSystemNavTarget(hudAction.nav);
          if (aiNavTarget && aiNavTarget !== 'diagnostics') {
            executeSystemNavigation(aiNavTarget);
          } else if (aiNavTarget === 'diagnostics') {
            setTelemetry((prev) => ({
              ...prev,
              shieldIntegrityPct: 100,
              defenseStatus: 'SECURE',
              synapticLoadPct: 24,
              coreTempK: 314,
            }));
            showSuitToast(
              'SYSTEM DIAGNOSTICS COMPLETE',
              'All Mark LXXXV core subsystems verified at 100%.',
              3800
            );
          }
        }
      }

      // If user explicitly asked to open Google Maps directions, launch silently after answer
      const explicitMapsNav = detectExplicitMapsNavigationIntent(userPrompt);
      if (explicitMapsNav.openDirections && explicitMapsNav.destination) {
        triggerGoogleMapsDirections(explicitMapsNav.destination, silentCoords);
      }

      // Read reply aloud if voice synthesis is enabled
      if (voiceSynthesisEnabled) {
        jarvisVoice.speak(replyText, {
          persona: nextActivePersona,
          voice: nextActiveVoiceName,
        });
      }
    } catch (error) {
      console.warn('Jarvis chat request failed after retry:', error);
      const errorMsg: ChatMessage = {
        id: `msg-${Date.now() + 1}`,
        sender: 'jarvis',
        text: "Boss, network thoda slow lag raha hai — ek second me dobara bhej dijiye, main yahin hoon.",
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        status: 'error',
      };
      setMessages((prev) => [...prev, errorMsg]);
      soundFx.playAlert();
    } finally {
      setIsComputing(false);
    }
  };

  // Toggle voice listening
  const handleToggleVoice = () => {
    if (isListening) {
      speechService.stopListening();
      setIsListening(false);
      return;
    }

    if (!speechService.getSupported()) {
      void handleRunDiagnostics();
      return;
    }

    setIsListening(true);
    soundFx.playPowerUp();

    speechService.startListening(
      (transcript, isFinal) => {
        if (isFinal && transcript.trim()) {
          setIsListening(false);
          handleSendMessage(transcript.trim());
        }
      },
      () => {
        setIsListening(false);
      },
      () => {
        setIsListening(false);
      },
      (scorePct) => {
        setIsListening(false);
        soundFx.playAlert();
        showSuitToast(
          `UNAUTHORIZED VOICE BLOCKED (${scorePct}%)`,
          'Owner Voice Lock active — sirf Ahad ki awaz ka command mana jayega.',
          4500
        );
      }
    );
  };

  // Execute Stark Protocol
  const handleExecuteProtocol = async (protocol: StarkProtocol) => {
    setTelemetry((prev) => ({
      ...prev,
      currentProtocol: protocol.name,
      defenseStatus:
        protocol.id === 'aegis_shield' || protocol.id === 'sentry_mode'
          ? 'COMBAT READY'
          : protocol.id === 'stealth_cloak'
          ? 'STEALTH'
          : 'SECURE',
      shieldIntegrityPct: protocol.id === 'aegis_shield' ? 100 : prev.shieldIntegrityPct,
      reactorOutputGigaWatts: protocol.id === 'arc_overclock' ? 4.85 : 3.45,
      coreTempK: protocol.id === 'arc_overclock' ? 365 : 318,
    }));

    if (protocol.id === 'arc_overclock' || protocol.id === 'house_party') {
      soundFx.playAlert();
    } else {
      soundFx.playConfirm();
    }

    try {
      const res = await fetch('/api/jarvis/protocol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          protocolName: protocol.name,
        }),
      });

      let reply = `Protocol ${protocol.name} successfully deployed, Sir.`;
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (data.speech) reply = data.speech;
      }

      const sysMsg: ChatMessage = {
        id: `sys-${Date.now()}`,
        sender: 'system',
        text: `[PROTOCOL OVERRIDE] Authorization code: ${protocol.code}\n${reply}`,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        protocol: protocol.name,
        commandLabel: protocol.name,
      };

      setMessages((prev) => [...prev, sysMsg]);

      if (voiceSynthesisEnabled) {
        jarvisVoice.speak(reply);
      }
    } catch {
      const fallbackMsg: ChatMessage = {
        id: `sys-${Date.now()}`,
        sender: 'system',
        text: `[PROTOCOL OVERRIDE] ${protocol.name} initiated locally. All parameters within safe tolerances.`,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        protocol: protocol.name,
      };
      setMessages((prev) => [...prev, fallbackMsg]);
    }
  };

  // Run full system diagnostics (single pass — never calls handleSendMessage to avoid recursion loops)
  const handleRunDiagnostics = async () => {
    soundFx.playConfirm();
    setTelemetry((prev) => ({
      ...prev,
      shieldIntegrityPct: 100,
      defenseStatus: 'SECURE',
      synapticLoadPct: 24,
      coreTempK: 314,
      reactorOutputGigaWatts: 3.45,
    }));

    const nowTime = new Date().toLocaleTimeString([], { hour12: false });
    const isFriday = activeVoice.persona === 'friday';
    const spokenSummary = isFriday
      ? 'Boss, maine poora Mark 85 system diagnose kar liya hai — Arc Reactor 3.45 gigawatts, shield integrity 100 percent, aur saare neural cores ekdum perfect chal रहे hain!'
      : 'Boss, maine poora Mark 85 system diagnose kar liya hai — Arc Reactor 3.45 gigawatts, shield integrity 100 percent, aur saare neural cores ekdum perfect chal rahe hain.';

    const diagReport = `${spokenSummary}\n\n[MARK LXXXV DIAGNOSTIC SWEEP · ${nowTime}]\n• ARC REACTOR CORE: 3.45 GW (OPTIMAL · 314 K)\n• SHIELD & ARMOR MATRIX: 100% INTEGRITY (SECURE)\n• GEMINI 4 LIVE & VOICE CORES: ONLINE (${activeVoice.voiceName.toUpperCase()})\n• INDEXED-DB MEMORY VAULT: ACTIVE & SYNCED`;

    const diagMsg: ChatMessage = {
      id: `diag-${Date.now()}`,
      sender: 'jarvis',
      text: diagReport,
      timestamp: nowTime,
      protocol: telemetry.currentProtocol,
      persona: activeVoice.persona,
      commandLabel: 'System Diagnostics',
    };

    setMessages((prev) => [...prev, diagMsg]);
    void jarvisMemoryVault.archiveMessage(
      'assistant',
      spokenSummary,
      isFriday ? 'FRIDAY' : 'JARVIS'
    );
    showSuitToast(
      'SYSTEM DIAGNOSTICS COMPLETE · 100% OPTIMAL',
      'Arc Reactor, Neural Voice & Memory Vault verified.',
      4500
    );

    if (voiceSynthesisEnabled) {
      jarvisVoice.speak(spokenSummary, {
        persona: activeVoice.persona,
        voice: activeVoice.voiceName,
      });
    }
  };

  // Autonomous Self-Heal & System Update routine
  const handleRunSelfHeal = async (speakResult = true) => {
    showSuitToast(
      'AUTONOMOUS SELF-HEAL & UPDATE RUNNING...',
      'Scanning neural voice cores, memory storage & firmware patches...',
      3500
    );

    const report = await runAutonomousSelfHeal({
      persona: activeVoice.persona,
      reason: 'manual_or_voice_self_heal',
    });

    setFirmwareVersion(report.firmwareVersion);
    setLastHealTime(report.timestamp);
    setTelemetry((prev) => ({
      ...prev,
      shieldIntegrityPct: 100,
      defenseStatus: 'SECURE',
      synapticLoadPct: 28,
      coreTempK: 312,
    }));

    const patchLines = report.patches
      .map((p) => `• [${p.status}] ${p.subsystem}: ${p.detail}`)
      .join('\n');

    const healMsg: ChatMessage = {
      id: `heal-${Date.now()}`,
      sender: 'jarvis',
      text: `${report.summaryHinglish}\n\n[AUTONOMOUS SYSTEM UPDATE: ${report.firmwareVersion}]\n${patchLines}`,
      timestamp: report.timestamp,
      protocol: telemetry.currentProtocol,
      persona: activeVoice.persona,
      commandLabel: `Self-Heal (${report.firmwareVersion})`,
    };

    setMessages((prev) => [...prev, healMsg]);
    showSuitToast(
      `SYSTEM UPDATED · ${report.firmwareVersion}`,
      `All subsystems verified & self-healed (${report.serverStatus}).`,
      5200
    );

    if (speakResult && voiceSynthesisEnabled) {
      jarvisVoice.speak(report.summaryHinglish, {
        persona: activeVoice.persona,
        voice: activeVoice.voiceName,
      });
    }
  };

  // Scan atmospheric location
  const handleScanLocation = async (location: string) => {
    try {
      const scanTarget = (!location || location === 'Current Coordinates') ? userLocation : location;
      const res = await fetch('/api/jarvis/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ location: scanTarget }),
      });

      let report = `Sir, ${location} ka live weather data verify nahi ho paya.`;
      let sources: GroundingSource[] = [];
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (data.report) report = data.report;
        if (Array.isArray(data.sources)) sources = data.sources;
      }

      const sysMsg: ChatMessage = {
        id: `sys-${Date.now()}`,
        sender: 'system',
        text: `[ATMOSPHERIC SCAN: ${location.toUpperCase()}]\n${report}`,
        timestamp: new Date().toLocaleTimeString([], { hour12: false }),
        commandLabel: 'Atmospheric Scan',
        sources: sources.length > 0 ? sources : undefined,
      };
      setMessages((prev) => [...prev, sysMsg]);

      if (voiceSynthesisEnabled) {
        jarvisVoice.speak(report);
      }
    } catch {
      handleSendMessage(`Provide weather and telemetry scan for ${location}`);
    }
  };

  // Ask Jarvis to analyze/prioritize notes
  const handleAskJarvisNotes = (notes: MissionNote[]) => {
    const summary = notes.map((n) => `- [${n.priority.toUpperCase()}] ${n.title}: ${n.content} (${n.completed ? 'COMPLETED' : 'PENDING'})`).join('\n');
    handleSendMessage(`Sir, please analyze our active mission directives and provide strategic prioritization:\n\n${summary}`);
  };

  // Reset session
  const handleResetSession = () => {
    jarvisVoice.stop();
    setMessages(createInitialMessages());
    sessionStorage.removeItem('jarvis_chat_history');
    setTelemetry((prev) => ({
      ...prev,
      currentProtocol: 'NORMAL',
      defenseStatus: 'SECURE',
      shieldIntegrityPct: 99.4,
      reactorOutputGigaWatts: 3.45,
    }));
  };

  const isVoiceLockActive = Boolean(voiceProfile && voiceProfile.enabled);

  const quotaExceededBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (viewMode === 'live') {
    return (
      <div data-hud-theme={theme}>
        {quotaExceededBanner}
        <JarvisLive
          autoConnect={liveAutoConnect}
          autoWakeEnabled={autoWakeEnabled}
          initialHudMode={themeToHudMode(theme)}
          selectedVoiceId={selectedVoiceId}
          onVoiceChange={(nextId) => setSelectedVoiceId(nextId)}
          voiceLockOpen={voiceLockOpen}
          onOpenVoiceLock={() => setVoiceLockOpen(true)}
          onSyncTheme={setTheme}
          onNavigateSystem={executeSystemNavigation}
          onToggleAutoWake={() => setAutoWakeEnabled((prev) => !prev)}
          onOpenClassicSuite={() => {
            setLiveAutoConnect(false);
            setViewMode('suite');
          }}
        />
        <VoiceBiometricsModal open={voiceLockOpen} onClose={() => setVoiceLockOpen(false)} />
        <OfflineIndicator />
      </div>
    );
  }

  const suitePalette = (() => {
    switch (theme) {
      case 'crimson':
        return {
          radial: 'rgba(239, 68, 68, 0.22)',
          grid: 'rgba(239, 68, 68, 0.09)',
          navBorder: 'border-red-500/50',
          tabActive: 'bg-red-500 text-white font-bold shadow-[0_0_14px_rgba(239,68,68,0.55)]',
          tabIdle: 'text-red-300 hover:text-white hover:bg-red-950/35',
          liveBtn: 'bg-red-500/20 hover:bg-red-500 border-red-400/80 text-red-300 hover:text-white shadow-[0_0_14px_rgba(239,68,68,0.4)]',
          toastBorder: 'border-red-500/75 shadow-[0_0_28px_rgba(239,68,68,0.35)]',
          toastAccent: 'text-red-400',
          footerBorder: 'border-red-900/50',
          footerDot: 'bg-red-500',
        };
      case 'emerald':
        return {
          radial: 'rgba(16, 185, 129, 0.2)',
          grid: 'rgba(16, 185, 129, 0.08)',
          navBorder: 'border-emerald-500/45',
          tabActive: 'bg-emerald-500 text-black font-bold shadow-[0_0_14px_rgba(16,185,129,0.55)]',
          tabIdle: 'text-emerald-300 hover:text-white hover:bg-emerald-950/35',
          liveBtn: 'bg-emerald-500/20 hover:bg-emerald-400 border-emerald-400/80 text-emerald-300 hover:text-black shadow-[0_0_14px_rgba(16,185,129,0.4)]',
          toastBorder: 'border-emerald-400/70 shadow-[0_0_28px_rgba(16,185,129,0.35)]',
          toastAccent: 'text-emerald-400',
          footerBorder: 'border-emerald-900/50',
          footerDot: 'bg-emerald-400',
        };
      case 'amber':
        return {
          radial: 'rgba(245, 158, 11, 0.2)',
          grid: 'rgba(245, 158, 11, 0.08)',
          navBorder: 'border-amber-500/50',
          tabActive: 'bg-amber-400 text-black font-bold shadow-[0_0_14px_rgba(245,158,11,0.55)]',
          tabIdle: 'text-amber-300 hover:text-white hover:bg-amber-950/35',
          liveBtn: 'bg-amber-500/20 hover:bg-amber-400 border-amber-400/80 text-amber-300 hover:text-black shadow-[0_0_14px_rgba(245,158,11,0.4)]',
          toastBorder: 'border-amber-400/75 shadow-[0_0_28px_rgba(245,158,11,0.35)]',
          toastAccent: 'text-amber-400',
          footerBorder: 'border-amber-900/50',
          footerDot: 'bg-amber-400',
        };
      case 'lightning_gold':
        return {
          radial: 'rgba(255, 234, 0, 0.3)',
          grid: 'rgba(255, 234, 0, 0.12)',
          navBorder: 'border-[#ffea00]/75 shadow-[0_0_24px_rgba(255,234,0,0.22)]',
          tabActive: 'bg-[#ffea00] text-black font-bold shadow-[0_0_20px_rgba(255,234,0,0.75)]',
          tabIdle: 'text-[#fff8b0] hover:text-white hover:bg-yellow-950/45',
          liveBtn: 'bg-[#ffea00]/25 hover:bg-[#ffea00] border-[#ffea00] text-[#fff8b0] hover:text-black shadow-[0_0_22px_rgba(255,234,0,0.55)]',
          toastBorder: 'border-[#ffea00] shadow-[0_0_34px_rgba(255,234,0,0.48)]',
          toastAccent: 'text-[#ffea00]',
          footerBorder: 'border-[#ffea00]/40',
          footerDot: 'bg-[#ffea00]',
        };
      default:
        return {
          radial: 'rgba(0, 240, 255, 0.2)',
          grid: 'rgba(0, 212, 255, 0.095)',
          navBorder: 'border-[#00f0ff]/45 shadow-[0_0_22px_rgba(0,240,255,0.16)]',
          tabActive: 'bg-[#00f0ff] text-[#02060e] font-bold shadow-[0_0_16px_rgba(0,240,255,0.65)]',
          tabIdle: 'text-cyan-300 hover:text-white hover:bg-cyan-950/45',
          liveBtn: 'bg-[#00f0ff]/20 hover:bg-[#00f0ff] border-[#00f0ff]/80 text-[#00f0ff] hover:text-[#02060e] shadow-[0_0_18px_rgba(0,240,255,0.42)]',
          toastBorder: 'border-[#00f0ff]/80 shadow-[0_0_32px_rgba(0,240,255,0.35)]',
          toastAccent: 'text-[#00f0ff]',
          footerBorder: 'border-[#00f0ff]/30',
          footerDot: 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]',
        };
    }
  })();

  return (
    <div
      data-hud-theme={theme}
      className="min-h-screen bg-[#02060e] text-cyan-100 flex flex-col relative selection:bg-[#00f0ff] selection:text-[#02060e] transition-colors duration-500"
    >
      {quotaExceededBanner}
      {/* Sci-fi HUD visor background grid synced with active HUD color */}
      <div
        className={`fixed inset-0 pointer-events-none transition-opacity duration-500 ${
          theme === 'lightning_gold' ? 'opacity-30' : 'opacity-26'
        }`}
        style={{
          backgroundImage: `radial-gradient(circle at 50% 38%, ${suitePalette.radial} 0%, transparent 68%), linear-gradient(${suitePalette.grid} 1px, transparent 1px), linear-gradient(90deg, ${suitePalette.grid} 1px, transparent 1px)`,
          backgroundSize: '100% 100%, 38px 38px, 38px 38px',
        }}
      />

      {/* Main Suit HUD Action Toast */}
      {suitToast && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md px-4 py-2.5 rounded-xl bg-[#020914]/95 border backdrop-blur-xl flex items-start justify-between gap-3 ${suitePalette.toastBorder}`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Sparkles className={`w-4 h-4 shrink-0 ${suitePalette.toastAccent}`} />
              <p className="font-hud text-xs font-bold tracking-wider text-white truncate">
                {suitToast.title}
              </p>
            </div>
            {suitToast.subtitle && (
              <p className="font-mono-tech text-[11px] text-cyan-200/80 mt-0.5">
                {suitToast.subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSuitToast(null)}
            aria-label="Dismiss HUD toast"
            className="p-1 rounded text-cyan-300/70 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header HUD */}
      <HeaderHud
        theme={theme}
        onThemeChange={(nextTheme) => applyThemeWithFx(nextTheme, 'Main Suit & 3D Hologram synchronized.')}
        autoMoodColor={autoMoodColor}
        onToggleAutoMoodColor={() => setAutoMoodColor((prev) => !prev)}
        soundEnabled={soundEnabled}
        onToggleSound={() => {
          const next = !soundEnabled;
          setSoundEnabled(next);
          soundFx.setMuted(!next);
        }}
        voiceSynthesisEnabled={voiceSynthesisEnabled}
        onToggleVoiceSynthesis={() => {
          const next = !voiceSynthesisEnabled;
          setVoiceSynthesisEnabled(next);
          if (!next) jarvisVoice.stop();
        }}
        currentProtocol={telemetry.currentProtocol}
        onResetSession={handleResetSession}
        language={language}
        onLanguageChange={(newLang) => {
          setLanguage(newLang);
          const recLang =
            newLang === 'hi' || newLang === 'hinglish'
              ? 'hi-IN'
              : newLang === 'ur'
              ? 'ur-PK'
              : newLang === 'en'
              ? 'en-GB'
              : 'hi-IN';
          speechService.setLanguage(recLang);
        }}
        airGestureEnabled={airGestureEnabled}
        onToggleAirGesture={() => setAirGestureEnabled(!airGestureEnabled)}
        activePersona={activeVoice.persona}
        activeVoiceName={activeVoice.voiceName}
        onTogglePersona={() => {
          executeSystemNavigation(
            activeVoice.persona === 'friday' ? 'switch_jarvis' : 'switch_friday'
          );
        }}
        voiceLockActive={isVoiceLockActive}
        voiceLockEnrolled={Boolean(voiceProfile)}
        onOpenVoiceLock={() => {
          suiteWakeRef.current?.stop();
          setVoiceLockOpen(true);
        }}
      />

      {/* Owner Voice Biometrics Modal */}
      <VoiceBiometricsModal open={voiceLockOpen} onClose={() => setVoiceLockOpen(false)} />

      {/* Stark Air Gesture Controller */}
      <AirGestureController
        enabled={airGestureEnabled}
        onToggle={() => setAirGestureEnabled(false)}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-5 flex flex-col gap-5 z-10">
        {/* Navigation Tabs (Mobile and Desktop Selector) */}
        <div className={`flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-xl bg-black/70 border font-hud text-xs shadow-lg overflow-x-auto whitespace-nowrap scrollbar-none flex-nowrap transition-all duration-500 ${suitePalette.navBorder}`}>
          <button
            onClick={() => {
              soundFx.playPowerUp();
              suiteWakeRef.current?.stop();
              jarvisVoice.stop();
              speechService.stopListening();
              setIsListening(false);
              setLiveAutoConnect(true);
              setViewMode('live');
            }}
            className={`min-w-[155px] sm:flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 border font-bold cursor-pointer ${suitePalette.liveBtn}`}
            title={autoWakeListening ? 'Always-on: Just say "Hello Jarvis" hands-free' : 'Open JARVIS Live'}
          >
            <Radio className="w-3.5 h-3.5 shrink-0 animate-pulse" />
            <span className="truncate">JARVIS LIVE</span>
            {autoWakeListening && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
            )}
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('console');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'console' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">CONSOLE</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('daily_life');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'daily_life' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">DAINIK SAHAYAK</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('protocols');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'protocols' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">PROTOCOLS</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('intel');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'intel' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">INTEL</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('memory');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'memory' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">MEMORY</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('vision');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'vision' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">VISION</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setActiveTab('apps');
            }}
            className={`min-w-[125px] sm:flex-1 py-2 px-2.5 rounded-lg flex items-center justify-center gap-1.5 transition-all text-center shrink-0 cursor-pointer ${
              activeTab === 'apps' ? suitePalette.tabActive : suitePalette.tabIdle
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">CONNECTED APPS</span>
          </button>
        </div>

        {/* Realistic 3D Holographic Human AI Avatar */}
        <ThreeDimensionalAvatar
          theme={theme}
          persona={activeVoice.persona}
          telemetry={telemetry}
          isSpeaking={isSpeaking}
          isListening={isListening}
          isComputing={isComputing}
          onAskJarvis={(prompt) => {
            handleSendMessage(prompt);
            setActiveTab('console');
          }}
          onToggleVoice={handleToggleVoice}
        />

        {/* Dedicated Dynamic Command & Response Chat Box (Always visible across all subsystems) */}
        <JarvisChatBox
          messages={messages}
          isComputing={isComputing}
          isListening={isListening}
          isSpeaking={isSpeaking}
          theme={theme}
          activePersona={activeVoice.persona}
          activeVoiceName={activeVoice.voiceName}
          onSendMessage={handleSendMessage}
          onToggleVoice={handleToggleVoice}
          onClearSession={handleResetSession}
        />

        {/* 2-Column Responsive Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Diagnostics Telemetry, Radar Scanner */}
          <div className="lg:col-span-5 flex flex-col gap-5">

            {/* Suit & System Telemetry Diagnostics */}
            <TelemetryPanel
              telemetry={telemetry}
              theme={theme}
              onRunDiagnostics={handleRunDiagnostics}
              onRunSelfHeal={() => void handleRunSelfHeal(true)}
              firmwareVersion={firmwareVersion}
              lastHealTime={lastHealTime}
            />

            {/* Radar & Orbital Satellite Scanner */}
            <RadarScanner
              theme={theme}
              onSelectTarget={(target, desc) => {
                handleSendMessage(`Analyze radar target: ${desc}`);
              }}
              onScanLocation={handleScanLocation}
            />
          </div>

          {/* Right Column: Console Terminal, Daily Life Helper, Protocols Deck, Intel Notes */}
          <div className="lg:col-span-7 flex flex-col gap-5">
            {/* Console Terminal */}
            <div className={activeTab === 'console' || activeTab === 'daily_life' ? 'block' : 'hidden lg:block'}>
              <ConsoleTerminal
                messages={messages}
                isComputing={isComputing}
                isSpeaking={isSpeaking}
                theme={theme}
                onSendMessage={handleSendMessage}
                voiceSynthesisEnabled={voiceSynthesisEnabled}
                onUnauthorizedVoice={(scorePct) => {
                  showSuitToast(
                    `UNAUTHORIZED VOICE BLOCKED (${scorePct}%)`,
                    'Owner Voice Lock active — doosre aadmi ki awaz ka command reject ho gaya.',
                    4500
                  );
                }}
                onTestAbsence={() => {
                  const simulated = simulateLongAbsence(activeVoice.persona);
                  const msg: ChatMessage = {
                    id: `proactive-${Date.now()}`,
                    sender: 'jarvis',
                    text: simulated.spokenLine,
                    timestamp: new Date().toLocaleTimeString([], { hour12: false }),
                    persona: activeVoice.persona,
                  };
                  setMessages((prev) => [...prev, msg]);
                  void jarvisMemoryVault.archiveMessage(
                    'assistant',
                    simulated.spokenLine,
                    activeVoice.shortName
                  );
                  showSuitToast(
                    `${activeVoice.shortName} PROACTIVE CHECK-IN`,
                    simulated.spokenLine,
                    5500
                  );
                  if (voiceSynthesisEnabled) {
                    void jarvisVoice.speak(simulated.spokenLine, {
                      persona: activeVoice.persona,
                      voice: activeVoice.voiceName,
                    });
                  }
                }}
              />
            </div>

            {/* Dainik Sahayak (Daily Life Helper: Budget, Timetable, Career, Health) */}
            <div className={activeTab === 'daily_life' || activeTab === 'console' ? 'block' : 'hidden'}>
              <DailyLifeHelper
                onAskJarvis={(prompt) => {
                  handleSendMessage(prompt);
                  setActiveTab('console');
                }}
              />
            </div>

            {/* Protocols Deck */}
            <div className={activeTab === 'protocols' ? 'block' : 'hidden'}>
              <ProtocolDeck
                theme={theme}
                activeProtocol={telemetry.currentProtocol}
                onExecuteProtocol={handleExecuteProtocol}
              />
            </div>

            {/* Intel Notes */}
            <div className={activeTab === 'intel' ? 'block' : 'hidden'}>
              <IntelLog
                theme={theme}
                onAskJarvisAboutNotes={handleAskJarvisNotes}
              />
            </div>

            {/* Quantum Memory Core */}
            <div className={activeTab === 'memory' ? 'block' : 'hidden'}>
              <MemoryCore
                theme={theme}
                longTermMemory={longTermMemory}
                onUpdateMemory={setLongTermMemory}
                onAskJarvis={(prompt) => {
                  handleSendMessage(prompt);
                  setActiveTab('console');
                }}
              />
            </div>

            {/* Visual Intelligence (Camera & Image Understanding) */}
            <div className={activeTab === 'vision' ? 'block' : 'hidden'}>
              <VisualScanner
                theme={theme}
                onAnalysisComplete={(resText) => {
                  handleSendMessage(`Here is my visual scan result: ${resText}`);
                }}
              />
            </div>

            {/* Connected Apps Hub */}
            <div className={activeTab === 'apps' ? 'block' : 'hidden'}>
              <ConnectedAppsHub
                theme={theme}
                onAskJarvis={(prompt) => {
                  handleSendMessage(prompt);
                  setActiveTab('console');
                }}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Futuristic Bottom Status Bar */}
      <footer className={`w-full border-t bg-black/80 px-4 py-2 font-mono-tech text-[10px] text-cyan-400/60 flex flex-wrap items-center justify-between gap-2 z-10 transition-colors duration-500 ${suitePalette.footerBorder}`}>
        <div className="flex items-center gap-2">
          <span className={`w-1.5 h-1.5 rounded-full ${suitePalette.footerDot}`} />
          <span>STARK INDUSTRIES QUANTUM NEURAL SUBSYSTEMS ONLINE</span>
        </div>
        <div className="flex items-center gap-4">
          <span>MODEL: GEMINI 4 + LIVE AUDIO</span>
          <span>HUD: {getThemeDisplayLabel(theme)}</span>
          <span className="text-white">AUTHORIZED PROTOCOL: {telemetry.currentProtocol}</span>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
