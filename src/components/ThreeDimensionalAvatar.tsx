import React, { useEffect, useState } from 'react';
import { ThemeColor, SystemTelemetry } from '../types/jarvis';
import { themeToHudMode } from '../services/jarvisAgentTools';
import { HologramFaceCanvas } from './HologramFaceCanvas';
import {
  Wifi,
  Battery,
  Database,
  Calendar,
  Clock,
  Activity,
  Sparkles,
  Shield,
} from 'lucide-react';

interface ThreeDimensionalAvatarProps {
  theme: ThemeColor;
  persona?: 'jarvis' | 'friday';
  telemetry: SystemTelemetry;
  isSpeaking: boolean;
  isListening: boolean;
  isComputing?: boolean;
  onAskJarvis: (prompt: string) => void;
  onToggleVoice: () => void;
}

export const ThreeDimensionalAvatar: React.FC<ThreeDimensionalAvatarProps> = ({
  theme,
  persona = 'jarvis',
  telemetry,
  isSpeaking,
  isListening,
  isComputing = false,
  onAskJarvis,
  onToggleVoice,
}) => {
  const [currentTime, setCurrentTime] = useState('');
  const [currentDate, setCurrentDate] = useState('');
  const [batteryLevel, setBatteryLevel] = useState(88);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString([], {
          hour12: false,
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      setCurrentDate(
        now.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      );
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);

    if (typeof navigator !== 'undefined' && (navigator as any).getBattery) {
      (navigator as any).getBattery().then((bat: any) => {
        setBatteryLevel(Math.round(bat.level * 100));
      });
    }

    return () => clearInterval(timer);
  }, []);

  const avatarTheme = (() => {
    switch (theme) {
      case 'crimson':
        return {
          outer: 'border-red-500/60 shadow-[0_0_45px_rgba(239,68,68,0.3)]',
          divider: 'border-red-800/60',
          badge: 'border-red-500/65',
          accentText: 'text-red-400',
          dot: 'bg-red-500',
        };
      case 'emerald':
        return {
          outer: 'border-emerald-500/55 shadow-[0_0_42px_rgba(16,185,129,0.28)]',
          divider: 'border-emerald-800/60',
          badge: 'border-emerald-500/60',
          accentText: 'text-emerald-400',
          dot: 'bg-emerald-400',
        };
      case 'amber':
        return {
          outer: 'border-amber-500/60 shadow-[0_0_42px_rgba(245,158,11,0.3)]',
          divider: 'border-amber-800/60',
          badge: 'border-amber-500/65',
          accentText: 'text-amber-400',
          dot: 'bg-amber-400',
        };
      case 'lightning_gold':
        return {
          outer: 'border-[#ffea00]/80 shadow-[0_0_55px_rgba(255,234,0,0.42)]',
          divider: 'border-[#ffea00]/45',
          badge: 'border-[#ffea00]/80 shadow-[0_0_18px_rgba(255,234,0,0.4)]',
          accentText: 'text-[#ffea00]',
          dot: 'bg-[#ffea00]',
        };
      default:
        return {
          outer: 'border-[#00f0ff]/60 shadow-[0_0_48px_rgba(0,240,255,0.28),inset_0_0_24px_rgba(0,168,255,0.1)]',
          divider: 'border-[#00f0ff]/35',
          badge: 'border-[#00f0ff]/75 shadow-[0_0_18px_rgba(0,240,255,0.35)]',
          accentText: 'text-[#00f0ff]',
          dot: 'bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]',
        };
    }
  })();

  return (
    <div className={`w-full rounded-2xl hud-glass-panel hud-energy-line border p-4 sm:p-6 relative overflow-hidden hud-bracket transition-all duration-500 ${avatarTheme.outer}`}>
      {/* Background scanlines and subtle holographic micro-grid */}
      <div className="absolute inset-0 hud-holo-grid pointer-events-none opacity-45" />
      <div className="absolute inset-0 hud-scanline pointer-events-none opacity-45" />

      {/* Top Header */}
      <div className={`flex flex-wrap items-center justify-between border-b pb-3 mb-4 z-10 relative transition-colors duration-500 ${avatarTheme.divider}`}>
        <div className="flex items-center gap-2">
          <div
            className={`w-3 h-3 rounded-full ${
              isListening
                ? 'bg-amber-400 animate-ping'
                : isSpeaking
                ? 'bg-emerald-400 animate-pulse'
                : isComputing
                ? 'bg-amber-500 animate-pulse'
                : `${avatarTheme.dot} animate-ping`
            }`}
          />
          <span className="font-hud text-xs sm:text-sm font-bold text-white tracking-widest hud-neon-text">
            J.A.R.V.I.S. 3D HOLOGRAPHIC HUMAN AVATAR
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono-tech text-cyan-300">
          <div className="flex items-center gap-1.5 bg-cyan-950/65 px-2.5 py-1 rounded border border-cyan-700/70 shadow-[0_0_12px_rgba(0,240,255,0.12)]">
            <Calendar className={`w-3.5 h-3.5 ${avatarTheme.accentText}`} />
            <span>{currentDate}</span>
          </div>
          <div className="flex items-center gap-1.5 bg-cyan-950/65 px-2.5 py-1 rounded border border-cyan-700/70 shadow-[0_0_12px_rgba(0,240,255,0.12)]">
            <Clock className={`w-3.5 h-3.5 ${avatarTheme.accentText}`} />
            <span className="text-white font-bold">{currentTime}</span>
          </div>
        </div>
      </div>

      {/* Main Dashboard Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center z-10 relative">
        {/* Left Telemetry Panels */}
        <div className="lg:col-span-4 flex flex-col gap-3 font-mono-tech text-xs">
          <div className="p-3 rounded-xl bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_16px_rgba(0,240,255,0.06)] backdrop-blur-md flex flex-col gap-2">
            <div className={`flex items-center justify-between font-bold border-b border-cyan-800/60 pb-1 ${avatarTheme.accentText}`}>
              <span className="flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> NEURAL TELEMETRY
              </span>
              <span className="text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-500/40 px-1.5 py-0.5 rounded">
                ONLINE
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center justify-between bg-cyan-950/35 border border-cyan-900/50 p-1.5 rounded">
                <span className="text-cyan-300/70">Core Temp:</span>
                <span className="text-white font-bold tabular-nums">{telemetry.coreTempK} K</span>
              </div>
              <div className="flex items-center justify-between bg-cyan-950/35 border border-cyan-900/50 p-1.5 rounded">
                <span className="text-cyan-300/70">Reactor:</span>
                <span className="text-white font-bold tabular-nums">{telemetry.reactorOutputGigaWatts} GW</span>
              </div>
              <div className="flex items-center justify-between bg-cyan-950/35 border border-cyan-900/50 p-1.5 rounded">
                <span className="text-cyan-300/70">Shields:</span>
                <span className="text-emerald-400 font-bold tabular-nums">{telemetry.shieldIntegrityPct}%</span>
              </div>
              <div className="flex items-center justify-between bg-cyan-950/35 border border-cyan-900/50 p-1.5 rounded">
                <span className="text-cyan-300/70">Protocol:</span>
                <span className="text-cyan-300 font-bold">{telemetry.currentProtocol}</span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_16px_rgba(0,240,255,0.06)] backdrop-blur-md flex flex-col gap-2">
            <div className={`flex items-center justify-between font-bold border-b border-cyan-800/60 pb-1 ${avatarTheme.accentText}`}>
              <span className="flex items-center gap-1.5">
                <Wifi className="w-3.5 h-3.5" /> DEVICE STATUS
              </span>
              <span className="text-white font-bold text-[11px] tabular-nums">{batteryLevel}% BATTERY</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-cyan-200">
              <span className="flex items-center gap-1">
                <Battery className={`w-3.5 h-3.5 ${avatarTheme.accentText}`} /> Power State:
              </span>
              <span className="text-emerald-400 font-bold">STABLE (AC Connected)</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-cyan-200">
              <span className="flex items-center gap-1">
                <Database className={`w-3.5 h-3.5 ${avatarTheme.accentText}`} /> Quantum Bandwidth:
              </span>
              <span className={`font-bold tabular-nums ${avatarTheme.accentText}`}>{telemetry.quantumBandwidthGbps} Gbps</span>
            </div>
          </div>
        </div>

        {/* Center: Real Anatomical 3D Holographic Face with Concentric Rotating Arc Reactor Rings */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center relative py-2">
          {/* Concentric Neon Blue Arc Reactor Reticle Rings behind the 3D Hologram */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-56 h-56 sm:w-64 sm:h-64 rounded-full hud-reticle-ring animate-arc-cw opacity-55"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute w-48 h-48 sm:w-52 sm:h-52 rounded-full border border-cyan-400/30 animate-arc-ccw opacity-60"
          />

          <HologramFaceCanvas
            theme="cyan"
            hudMode={themeToHudMode(theme)}
            persona={persona}
            isSpeaking={isSpeaking}
            onClick={onToggleVoice}
            title="Click to toggle voice interaction"
          />

          {/* Floating Status Badge */}
          <div className={`absolute bottom-1 px-3 py-1 rounded-full bg-[#020817]/90 border backdrop-blur-md flex items-center gap-1.5 shadow-lg pointer-events-none transition-all duration-500 ${avatarTheme.badge}`}>
            <span
              className={`w-2 h-2 rounded-full ${
                isListening
                  ? 'bg-amber-400 animate-ping'
                  : isSpeaking
                  ? 'bg-emerald-400 animate-pulse'
                  : isComputing
                  ? 'bg-amber-500 animate-pulse'
                  : avatarTheme.dot
              }`}
            />
            <span className="font-mono-tech text-[10px] text-white tracking-widest uppercase">
              {isListening
                ? 'LISTENING...'
                : isSpeaking
                ? 'LIP-SYNC ACTIVE...'
                : isComputing
                ? 'SYNTHESIZING...'
                : 'HOLOGRAPHIC STANDBY'}
            </span>
          </div>
        </div>

        {/* Right Action Panels */}
        <div className="lg:col-span-4 flex flex-col gap-3 font-mono-tech text-xs">
          <div className="p-3 rounded-xl bg-black/60 border border-cyan-900/80 backdrop-blur-md flex flex-col gap-2">
            <div className="flex items-center justify-between text-cyan-400 font-bold border-b border-cyan-900 pb-1">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-spin" /> NEURAL INTERFACE
              </span>
              <span className="text-[10px] text-cyan-300">READY</span>
            </div>
            <p className="text-[11px] text-cyan-200 leading-relaxed">
              Click the 3D hologram to speak, or open JARVIS LIVE for real-time two-way Hinglish audio with voice lip-sync.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-black/60 border border-cyan-900/80 backdrop-blur-md flex flex-col gap-2">
            <div className="text-cyan-400 font-bold border-b border-cyan-900 pb-1 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> STARK PROTOCOLS
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onAskJarvis('Execute House Party Protocol')}
                className="px-2.5 py-1.5 rounded bg-cyan-950/60 border border-cyan-800 text-[11px] text-cyan-200 hover:text-white hover:border-cyan-400 transition-all text-left truncate cursor-pointer"
              >
                🚀 House Party
              </button>
              <button
                onClick={() => onAskJarvis('Execute Aegis Shield Protocol')}
                className="px-2.5 py-1.5 rounded bg-cyan-950/60 border border-cyan-800 text-[11px] text-cyan-200 hover:text-white hover:border-cyan-400 transition-all text-left truncate cursor-pointer"
              >
                🛡️ Aegis Shield
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
