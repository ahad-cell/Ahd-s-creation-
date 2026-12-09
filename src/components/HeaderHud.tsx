import React, { useState, useEffect } from 'react';
import { ThemeColor } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import {
  ShieldAlert,
  Volume2,
  VolumeX,
  Palette,
  Clock,
  Sparkles,
  Maximize2,
  Minimize2,
  RotateCcw,
  AudioLines,
  Languages,
  Hand,
  Fingerprint,
} from 'lucide-react';

export type LanguageMode = 'auto' | 'hi' | 'hinglish' | 'ur' | 'en';

interface HeaderHudProps {
  theme: ThemeColor;
  onThemeChange: (theme: ThemeColor) => void;
  autoMoodColor?: boolean;
  onToggleAutoMoodColor?: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  voiceSynthesisEnabled: boolean;
  onToggleVoiceSynthesis: () => void;
  currentProtocol: string;
  onResetSession: () => void;
  language: LanguageMode;
  onLanguageChange: (lang: LanguageMode) => void;
  airGestureEnabled: boolean;
  onToggleAirGesture: () => void;
  activePersona?: 'jarvis' | 'friday';
  activeVoiceName?: string;
  onTogglePersona?: () => void;
  voiceLockActive?: boolean;
  voiceLockEnrolled?: boolean;
  onOpenVoiceLock?: () => void;
}

export const HeaderHud: React.FC<HeaderHudProps> = ({
  theme,
  onThemeChange,
  autoMoodColor = true,
  onToggleAutoMoodColor,
  soundEnabled,
  onToggleSound,
  voiceSynthesisEnabled,
  onToggleVoiceSynthesis,
  currentProtocol,
  onResetSession,
  language,
  onLanguageChange,
  airGestureEnabled,
  onToggleAirGesture,
  activePersona = 'jarvis',
  activeVoiceName = 'Fenrir',
  onTogglePersona,
  voiceLockActive = false,
  voiceLockEnrolled = false,
  onOpenVoiceLock,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [utcTime, setUtcTime] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [showThemeMenu, setShowThemeMenu] = useState<boolean>(false);
  const [showLangMenu, setShowLangMenu] = useState<boolean>(false);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('en-US', {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setUtcTime(
        now.toUTCString().slice(17, 25) + ' UTC'
      );
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const toggleFullscreen = () => {
    soundFx.playClick();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  };

  const getThemeBadge = (t: ThemeColor) => {
    switch (t) {
      case 'crimson':
        return 'bg-[#ff0033] shadow-[0_0_8px_#ff0033]';
      case 'emerald':
        return 'bg-[#10b981] shadow-[0_0_8px_#10b981]';
      case 'amber':
        return 'bg-[#f59e0b] shadow-[0_0_8px_#f59e0b]';
      case 'lightning_gold':
        return 'bg-[#ffea00] shadow-[0_0_12px_#ffea00]';
      default:
        return 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]';
    }
  };

  const headerTheme = (() => {
    switch (theme) {
      case 'crimson':
        return {
          border: 'border-red-500/45',
          topLine: 'via-red-500/80',
          badgeBg: 'bg-red-950/60 border-red-500/70 text-red-300',
          titleGrad: 'from-red-400 via-rose-200 to-white',
          pill: 'bg-red-950/60 border-red-500/50 text-red-300',
          dot: 'bg-red-500',
          subtitle: 'text-red-400/80',
        };
      case 'emerald':
        return {
          border: 'border-emerald-500/45',
          topLine: 'via-emerald-400/80',
          badgeBg: 'bg-emerald-950/60 border-emerald-500/70 text-emerald-300',
          titleGrad: 'from-emerald-300 via-teal-200 to-white',
          pill: 'bg-emerald-950/60 border-emerald-500/50 text-emerald-300',
          dot: 'bg-emerald-400',
          subtitle: 'text-emerald-400/80',
        };
      case 'amber':
        return {
          border: 'border-amber-500/45',
          topLine: 'via-amber-400/80',
          badgeBg: 'bg-amber-950/60 border-amber-500/70 text-amber-300',
          titleGrad: 'from-amber-300 via-yellow-200 to-white',
          pill: 'bg-amber-950/60 border-amber-500/50 text-amber-300',
          dot: 'bg-amber-400',
          subtitle: 'text-amber-400/80',
        };
      case 'lightning_gold':
        return {
          border: 'border-[#ffea00]/65 shadow-[0_2px_24px_rgba(255,234,0,0.22)]',
          topLine: 'via-[#ffea00]',
          badgeBg: 'bg-yellow-950/70 border-[#ffea00] text-[#fff8b0] shadow-[0_0_16px_rgba(255,234,0,0.45)]',
          titleGrad: 'from-[#ffea00] via-[#fff8b0] to-white',
          pill: 'bg-yellow-950/70 border-[#ffea00]/70 text-[#ffea00]',
          dot: 'bg-[#ffea00]',
          subtitle: 'text-[#ffea00]/85',
        };
      default:
        return {
          border: 'border-[#00f0ff]/45 shadow-[0_2px_28px_rgba(0,240,255,0.16)]',
          topLine: 'via-[#00f0ff]',
          badgeBg: 'bg-cyan-950/70 border-[#00f0ff]/75 text-[#00f0ff] shadow-[0_0_16px_rgba(0,240,255,0.38)]',
          titleGrad: 'from-[#00f0ff] via-sky-200 to-white',
          pill: 'bg-cyan-950/65 border-[#00f0ff]/55 text-[#00f0ff] shadow-[0_0_10px_rgba(0,240,255,0.22)]',
          dot: 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]',
          subtitle: 'text-cyan-300/80',
        };
    }
  })();

  return (
    <header className={`relative w-full border-b ${headerTheme.border} hud-glass-panel hud-energy-line px-3 sm:px-6 py-2.5 z-20 transition-all duration-500`}>
      {/* Top micro decorative tech lines */}
      <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent ${headerTheme.topLine} to-transparent transition-all duration-500`} />

      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Stark Brand & System Identification */}
        <div className="flex items-center gap-3">
          <div className={`relative flex items-center justify-center w-9 h-9 rounded-md border hud-bracket animate-neon-pulse transition-all duration-500 ${headerTheme.badgeBg}`}>
            <span className="font-hud font-extrabold text-sm tracking-wider">
              {activePersona === 'friday' ? 'F' : 'J'}
            </span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h1 className={`font-hud font-black text-white text-base sm:text-lg tracking-wider bg-gradient-to-r ${headerTheme.titleGrad} bg-clip-text text-transparent`}>
                {activePersona === 'friday' ? 'F.R.I.D.A.Y.' : 'J.A.R.V.I.S.'}
              </h1>
              <span className={`text-[10px] font-mono-tech px-1.5 py-0.5 rounded border transition-all duration-500 ${headerTheme.pill}`}>
                MARK LXXXV
              </span>
            </div>
            <p className={`text-[10px] font-mono-tech tracking-widest hidden sm:block transition-colors duration-500 ${headerTheme.subtitle}`}>
              STARK INDUSTRIES • {activePersona === 'friday' ? `FEMALE CORE (${activeVoiceName.toUpperCase()})` : `MALE CORE (${activeVoiceName.toUpperCase()})`}
            </p>
          </div>
        </div>

        {/* Center: Live Time & Status Banner */}
        <div className="hidden md:flex items-center gap-4 text-xs font-mono-tech">
          <div className="flex items-center gap-1.5 text-cyan-300/80">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-white font-bold">{currentTime}</span>
            <span className="text-cyan-500 text-[10px]">({utcTime})</span>
          </div>

          <div className="h-3 w-px bg-cyan-800/60" />

          <div className="flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full animate-ping ${headerTheme.dot}`} />
            <span className="text-cyan-300/90 font-mono-tech text-[11px]">
              PROTOCOL: <strong className="text-white uppercase">{currentProtocol}</strong>
            </span>
          </div>
        </div>

        {/* Right: Controls (Persona Switch, Voice Lock, Air Gesture, SFX, TTS, Themes, Fullscreen, Reset) */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Male JARVIS / Female FRIDAY Instant Switch Button */}
          {onTogglePersona && (
            <button
              onClick={() => {
                soundFx.playClick();
                onTogglePersona();
              }}
              className={`px-2.5 py-2 rounded-md border text-[11px] font-hud font-bold tracking-wider transition-all flex items-center gap-1.5 cursor-pointer ${
                activePersona === 'friday'
                  ? 'bg-pink-950/60 border-pink-400/80 text-pink-200 shadow-[0_0_12px_rgba(244,114,182,0.35)]'
                  : 'bg-cyan-950/50 border-cyan-700/60 text-cyan-200 hover:border-cyan-400'
              }`}
              title={
                activePersona === 'friday'
                  ? 'Female FRIDAY Active — Tap to switch to Male JARVIS'
                  : 'Male JARVIS Active — Tap to switch to Female FRIDAY'
              }
            >
              <span>{activePersona === 'friday' ? '♀ FRIDAY' : '♂ JARVIS'}</span>
            </button>
          )}

          {/* Owner Voice Biometric Lock Button */}
          {onOpenVoiceLock && (
            <button
              onClick={() => {
                soundFx.playClick();
                onOpenVoiceLock();
              }}
              className={`p-2 rounded-md border text-xs font-mono-tech transition-all flex items-center gap-1.5 cursor-pointer ${
                voiceLockActive
                  ? 'bg-emerald-950/80 border-emerald-400 text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.45)]'
                  : voiceLockEnrolled
                  ? 'bg-amber-950/60 border-amber-500/60 text-amber-300'
                  : 'bg-cyan-950/50 border-cyan-700/60 text-cyan-300 hover:border-cyan-400'
              }`}
              title={
                voiceLockActive
                  ? 'Owner Voice Lock: ACTIVE (Sirf aapki awaz)'
                  : 'Setup Owner-Only Voice Lock'
              }
            >
              <Fingerprint className="w-4 h-4" />
              <span className="hidden xl:inline">
                {voiceLockActive ? 'VOICE LOCKED' : 'VOICE LOCK'}
              </span>
            </button>
          )}

          {/* Air Gesture Mouse Toggle */}
          <button
            onClick={() => {
              soundFx.playClick();
              onToggleAirGesture();
            }}
            className={`p-2 rounded-md border text-xs font-mono-tech transition-all flex items-center gap-1.5 ${
              airGestureEnabled
                ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.5)] animate-pulse'
                : 'bg-black/40 border-gray-700/60 text-gray-400 hover:text-cyan-300'
            }`}
            title={airGestureEnabled ? 'Air Gesture Mouse: ACTIVE' : 'Air Gesture Mouse: OFF'}
          >
            <Hand className="w-4 h-4 text-cyan-400" />
            <span className="hidden xl:inline">{airGestureEnabled ? 'AIR MOUSE ON' : 'AIR MOUSE'}</span>
          </button>
          {/* Voice Output Toggle */}
          <button
            onClick={() => {
              soundFx.playClick();
              onToggleVoiceSynthesis();
            }}
            className={`p-2 rounded-md border text-xs font-mono-tech transition-all flex items-center gap-1.5 ${
              voiceSynthesisEnabled
                ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.3)]'
                : 'bg-black/40 border-gray-700/60 text-gray-400 hover:text-cyan-300'
            }`}
            title={voiceSynthesisEnabled ? 'JARVIS Voice: Speaking Out Loud' : 'JARVIS Voice: Muted Text Only'}
          >
            <AudioLines className="w-4 h-4" />
            <span className="hidden xl:inline">{voiceSynthesisEnabled ? 'VOICE ON' : 'VOICE MUTED'}</span>
          </button>

          {/* Language Selector Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                soundFx.playClick();
                setShowLangMenu(!showLangMenu);
                setShowThemeMenu(false);
              }}
              className="p-2 rounded-md border border-cyan-800/60 bg-cyan-950/40 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-900/30 transition-all flex items-center gap-1.5"
              title="Jarvis Language: Hindi / English / Hinglish / Urdu"
            >
              <Languages className="w-4 h-4 text-cyan-400" />
              <span className="text-[11px] font-mono-tech uppercase font-bold hidden sm:inline">
                {language === 'auto' ? 'AUTO' : language === 'hi' ? 'हिन्दी' : language === 'hinglish' ? 'HINGLISH' : language === 'ur' ? 'اردو' : 'EN'}
              </span>
            </button>

            {showLangMenu && (
              <div className="absolute right-0 mt-2 w-52 sm:w-52 max-w-[calc(100vw-2.5rem)] max-h-[70vh] overflow-y-auto bg-slate-950/95 border border-cyan-700/60 rounded-lg p-2 shadow-2xl backdrop-blur-md z-50 font-mono-tech text-xs">
                <div className="text-[10px] text-cyan-400/80 px-2 py-1 uppercase tracking-wider border-b border-cyan-900/60 mb-1">
                  Voice & Language Mode
                </div>
                {[
                  { id: 'auto', label: '🌐 Auto (All Languages)', desc: 'Smart auto-detection' },
                  { id: 'hi', label: '🇮🇳 हिन्दी (Pure Hindi)', desc: 'Devanagari script & speech' },
                  { id: 'hinglish', label: '🔤 Hinglish (Aam Bolchal)', desc: 'Hindi in English letters' },
                  { id: 'ur', label: '🇵🇰 اردو (Urdu)', desc: 'Adab aur tehzeeb' },
                  { id: 'en', label: '🇬🇧 English (British Stark)', desc: 'Iconic Jarvis accent' },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      soundFx.playConfirm();
                      onLanguageChange(item.id as LanguageMode);
                      setShowLangMenu(false);
                    }}
                    className={`w-full flex flex-col items-start px-2.5 py-1.5 rounded text-left transition-colors ${
                      language === item.id ? 'bg-cyan-900/50 text-white font-bold' : 'text-cyan-200/80 hover:bg-cyan-950'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="text-[9px] text-cyan-500/70">{item.desc}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Sound FX SFX Toggle */}
          <button
            onClick={() => {
              onToggleSound();
              soundFx.playClick();
            }}
            className={`p-2 rounded-md border text-xs transition-all ${
              soundEnabled
                ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300'
                : 'bg-black/40 border-gray-700/60 text-gray-500'
            }`}
            title={soundEnabled ? 'HUD Sound Effects: Active' : 'HUD Sound Effects: Muted'}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Theme Selector Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                soundFx.playClick();
                setShowThemeMenu(!showThemeMenu);
              }}
              className="p-2 rounded-md border border-cyan-800/60 bg-cyan-950/40 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-900/30 transition-all flex items-center gap-1.5"
              title="Change HUD Theme"
            >
              <Palette className="w-4 h-4" />
              <span className={`w-2.5 h-2.5 rounded-full ${getThemeBadge(theme)}`} />
            </button>

            {showThemeMenu && (
              <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-2.5rem)] max-h-[70vh] overflow-y-auto bg-slate-950/95 border border-cyan-700/60 rounded-lg p-2 shadow-2xl backdrop-blur-md z-50 font-mono-tech text-xs">
                <div className="text-[10px] text-cyan-400/80 px-2 py-1 uppercase tracking-wider border-b border-cyan-900/60 mb-1">
                  HUD Color Spectrum
                </div>
                {[
                  { id: 'cyan', label: 'Stark Arc Cyan', color: 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]' },
                  { id: 'crimson', label: 'Mark IV Crimson', color: 'bg-[#ff0033] shadow-[0_0_8px_#ff0033]' },
                  { id: 'emerald', label: 'Stealth Emerald', color: 'bg-[#10b981] shadow-[0_0_8px_#10b981]' },
                  { id: 'amber', label: 'Quantum Gold', color: 'bg-[#f59e0b] shadow-[0_0_8px_#f59e0b]' },
                  {
                    id: 'lightning_gold',
                    label: '⚡ Lightning Gold',
                    color: 'bg-[#ffea00] shadow-[0_0_10px_#ffea00]',
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (item.id === 'lightning_gold') {
                        soundFx.playPowerUp();
                      } else if (item.id === 'crimson') {
                        soundFx.playAlert();
                      } else {
                        soundFx.playClick();
                      }
                      onThemeChange(item.id as ThemeColor);
                      setShowThemeMenu(false);
                    }}
                    className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded text-left transition-colors ${
                      theme === item.id
                        ? item.id === 'lightning_gold'
                          ? 'bg-[#ffea00]/20 text-[#fff8b0] font-bold border border-[#ffea00]/50'
                          : 'bg-cyan-900/50 text-white font-bold'
                        : 'text-cyan-200/80 hover:bg-cyan-950'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${item.color}`} />
                    <span>{item.label}</span>
                  </button>
                ))}

                {onToggleAutoMoodColor && (
                  <div className="mt-1.5 pt-1.5 border-t border-cyan-900/60">
                    <button
                      onClick={() => {
                        soundFx.playClick();
                        onToggleAutoMoodColor();
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-left transition-colors ${
                        autoMoodColor
                          ? 'bg-amber-500/15 text-amber-200 border border-amber-400/40'
                          : 'text-cyan-300/60 hover:bg-cyan-950'
                      }`}
                      title="Automatically shift HUD color to match the tone of JARVIS's answer"
                    >
                      <span className="flex items-center gap-1.5 text-[11px]">
                        <Sparkles className="w-3.5 h-3.5 text-[#ffea00]" />
                        <span>Auto Mood Color</span>
                      </span>
                      <span
                        className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                          autoMoodColor
                            ? 'bg-emerald-500/25 text-emerald-300'
                            : 'bg-white/10 text-gray-400'
                        }`}
                      >
                        {autoMoodColor ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Fullscreen Button */}
          <button
            onClick={toggleFullscreen}
            className="p-2 rounded-md border border-cyan-800/60 bg-cyan-950/40 text-cyan-300 hover:border-cyan-400 transition-all hidden sm:block"
            title="Toggle Fullscreen Sci-Fi HUD"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Reset Session */}
          <button
            onClick={() => {
              soundFx.playAlert();
              onResetSession();
            }}
            className="p-2 rounded-md border border-red-900/60 bg-red-950/30 text-red-400 hover:border-red-500 transition-all"
            title="Reset Chat & Subroutines"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
