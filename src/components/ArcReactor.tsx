import React, { useEffect, useState } from 'react';
import { soundFx } from '../services/soundFx';
import { ThemeColor } from '../types/jarvis';
import { Mic, MicOff, Volume2, Cpu, Zap, Activity, UserCheck } from 'lucide-react';

interface ArcReactorProps {
  isListening: boolean;
  isSpeaking: boolean;
  isComputing: boolean;
  theme: ThemeColor;
  onToggleVoice: () => void;
  outputPower?: number;
  coreTemp?: number;
}

export const ArcReactor: React.FC<ArcReactorProps> = ({
  isListening,
  isSpeaking,
  isComputing,
  theme,
  onToggleVoice,
  outputPower = 3.45,
  coreTemp = 318,
}) => {
  const [pulse, setPulse] = useState(false);

  // Periodic heartbeat pulse
  useEffect(() => {
    const interval = setInterval(() => {
      setPulse((p) => !p);
    }, 1400);
    return () => clearInterval(interval);
  }, []);

  const getThemeColors = () => {
    switch (theme) {
      case 'crimson':
        return {
          glow: 'rgba(239, 68, 68, 0.7)',
          core: '#ef4444',
          sub: '#f87171',
          bgGlow: 'from-red-950/50 via-red-900/20 to-transparent',
          border: 'border-red-500/50',
          text: 'text-red-400',
        };
      case 'emerald':
        return {
          glow: 'rgba(16, 185, 129, 0.7)',
          core: '#10b981',
          sub: '#34d399',
          bgGlow: 'from-emerald-950/50 via-emerald-900/20 to-transparent',
          border: 'border-emerald-500/50',
          text: 'text-emerald-400',
        };
      case 'amber':
        return {
          glow: 'rgba(245, 158, 11, 0.7)',
          core: '#f59e0b',
          sub: '#fbbf24',
          bgGlow: 'from-amber-950/50 via-amber-900/20 to-transparent',
          border: 'border-amber-500/50',
          text: 'text-amber-400',
        };
      case 'lightning_gold':
        return {
          glow: 'rgba(255, 234, 0, 0.92)',
          core: '#ffea00',
          sub: '#fff8b0',
          bgGlow: 'from-yellow-900/60 via-amber-800/30 to-transparent',
          border: 'border-yellow-300/80',
          text: 'text-yellow-300',
        };
      case 'cyan':
      default:
        return {
          glow: 'rgba(6, 182, 212, 0.7)',
          core: '#06b6d4',
          sub: '#22d3ee',
          bgGlow: 'from-cyan-950/50 via-cyan-900/20 to-transparent',
          border: 'border-cyan-500/50',
          text: 'text-cyan-400',
        };
    }
  };

  const themeColors = getThemeColors();

  const handleCoreClick = () => {
    soundFx.playJarvisChime();
    onToggleVoice();
  };

  return (
    <div className="flex flex-col items-center justify-center select-none relative py-4">
      {/* Background ambient radial glow */}
      <div
        className={`absolute w-72 h-72 sm:w-84 sm:h-84 rounded-full bg-gradient-to-tr ${themeColors.bgGlow} filter blur-3xl pointer-events-none transition-all duration-700 ${
          isSpeaking || isListening ? 'scale-125 opacity-90' : 'scale-100 opacity-70'
        }`}
      />

      {/* Main Human Hologram Avatar Container */}
      <div
        onClick={handleCoreClick}
        className="relative w-64 h-64 sm:w-76 sm:h-76 cursor-pointer flex items-center justify-center group"
        title="Click to toggle Voice Command / Hologram AI"
      >
        {/* Layer 0: Audio Wave Equalizer Bars around the Hologram */}
        {(isSpeaking || isListening) && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            {Array.from({ length: 36 }).map((_, i) => {
              const rotation = i * 10;
              const heightMultiplier = isSpeaking
                ? Math.sin((i + Date.now() / 200) * 0.8) * 16 + 26
                : Math.cos(i) * 12 + 20;
              return (
                <div
                  key={i}
                  className="absolute w-1 rounded-full transition-all duration-75"
                  style={{
                    height: `${heightMultiplier}px`,
                    transform: `rotate(${rotation}deg) translateY(-150px)`,
                    backgroundColor: themeColors.core,
                    opacity: 0.85,
                    boxShadow: `0 0 10px ${themeColors.glow}`,
                  }}
                />
              );
            })}
          </div>
        )}

        {/* Layer 1: Outer Rotating Tech HUD Rings */}
        <div
          className={`absolute inset-0 rounded-full border border-dashed ${themeColors.border} opacity-50 transition-transform duration-1000 ${
            isComputing ? 'animate-arc-cw-fast' : 'animate-arc-cw'
          }`}
        />

        <div
          className={`absolute inset-4 rounded-full border-2 border-dotted ${themeColors.border} opacity-60 animate-arc-ccw`}
        />

        {/* Layer 2: Holographic Projector Base & Glowing Disk */}
        <div className="absolute inset-8 rounded-full border border-cyan-800/80 bg-slate-950/80 backdrop-blur-md flex items-center justify-center shadow-[0_0_30px_rgba(6,182,212,0.3)] overflow-hidden">
          {/* Scanline effect inside core */}
          <div className="absolute inset-0 hud-scanline pointer-events-none opacity-40" />

          {/* Central 3D Human Hologram Silhouette SVG */}
          <div className={`relative flex items-center justify-center transition-all duration-500 ${isSpeaking ? 'scale-110' : 'scale-100'}`}>
            <svg
              viewBox="0 0 200 200"
              className="w-36 h-36 sm:w-44 sm:h-44 drop-shadow-[0_0_15px_rgba(6,182,212,0.8)]"
              style={{ filter: `drop-shadow(0 0 10px ${themeColors.core})` }}
            >
              {/* Outer holographic grid circles */}
              <circle cx="100" cy="100" r="90" fill="none" stroke={themeColors.core} strokeWidth="0.5" strokeDasharray="4 4" opacity="0.4" />
              <circle cx="100" cy="100" r="70" fill="none" stroke={themeColors.sub} strokeWidth="0.8" opacity="0.3" />

              {/* Holographic Human Torso / Silhouette wireframe */}
              <g fill="none" stroke={themeColors.core} strokeWidth="1.2" opacity="0.95">
                {/* Head */}
                <ellipse cx="100" cy="52" rx="15" ry="18" fill={themeColors.core} fillOpacity="0.15" stroke={themeColors.core} strokeWidth="1.5" />
                
                {/* Neural Crown / Sensors on Head */}
                <path d="M90 38 L100 32 L110 38" stroke={themeColors.sub} strokeWidth="1" />

                {/* Neck & Shoulders */}
                <path d="M92 70 L95 82 L105 82 L108 70 Z" fill={themeColors.core} fillOpacity="0.2" />
                <path d="M65 95 C 75 88, 90 85, 100 85 C 110 85, 125 88, 135 95 C 145 102, 148 115, 142 125 C 138 110, 120 100, 100 100 C 80 100, 62 110, 58 125 C 52 115, 55 102, 65 95 Z" fill={themeColors.core} fillOpacity="0.25" stroke={themeColors.core} strokeWidth="1.5" />

                {/* Torso & Core */}
                <path d="M70 120 L80 175 L120 175 L130 120 Z" fill={themeColors.core} fillOpacity="0.15" stroke={themeColors.core} strokeWidth="1" />
                
                {/* Center Heart / Neural Arc Core inside chest */}
                <circle cx="100" cy="135" r="10" fill={isListening ? '#f59e0b' : themeColors.core} fillOpacity="0.8" stroke="#ffffff" strokeWidth="1.5" />
                <circle cx="100" cy="135" r="16" fill="none" stroke={themeColors.sub} strokeWidth="1" strokeDasharray="3 3" className="animate-spin" style={{ animationDuration: '6s' }} />

                {/* Holographic data connection nodes / dots */}
                <circle cx="85" cy="115" r="2" fill={themeColors.sub} />
                <circle cx="115" cy="115" r="2" fill={themeColors.sub} />
                <circle cx="90" cy="155" r="2" fill={themeColors.sub} />
                <circle cx="110" cy="155" r="2" fill={themeColors.sub} />

                {/* Neural connection lines */}
                <line x1="85" y1="115" x2="100" y2="135" stroke={themeColors.sub} strokeWidth="0.7" opacity="0.6" />
                <line x1="115" y1="115" x2="100" y2="135" stroke={themeColors.sub} strokeWidth="0.7" opacity="0.6" />
              </g>

              {/* Floating holographic UI brackets */}
              <path d="M25 40 L20 40 L20 55" fill="none" stroke={themeColors.core} strokeWidth="1.5" opacity="0.7" />
              <path d="M175 40 L180 40 L180 55" fill="none" stroke={themeColors.core} strokeWidth="1.5" opacity="0.7" />
              <path d="M25 160 L20 160 L20 145" fill="none" stroke={themeColors.core} strokeWidth="1.5" opacity="0.7" />
              <path d="M175 160 L180 160 L180 145" fill="none" stroke={themeColors.core} strokeWidth="1.5" opacity="0.7" />
            </svg>
          </div>
        </div>

        {/* Layer 3: Floating Status Badge */}
        <div className="absolute -bottom-3 px-3 py-1 rounded-full bg-black/80 border border-cyan-500/60 backdrop-blur-md flex items-center gap-1.5 shadow-lg">
          <span
            className={`w-2 h-2 rounded-full ${
              isListening ? 'bg-amber-400 animate-ping' : isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-cyan-400'
            }`}
          />
          <span className="font-mono-tech text-[10px] text-white tracking-widest uppercase">
            {isListening ? 'LISTENING...' : isSpeaking ? 'SPEAKING...' : 'AI AVATAR ACTIVE'}
          </span>
        </div>
      </div>
    </div>
  );
};
