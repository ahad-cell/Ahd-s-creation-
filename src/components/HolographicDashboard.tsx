import React, { useState, useEffect } from 'react';
import { ThemeColor, SystemTelemetry } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import { Cpu, Wifi, Battery, Database, Calendar, Clock, Activity, Sparkles, User, Shield, Radio } from 'lucide-react';

interface HolographicDashboardProps {
  theme: ThemeColor;
  telemetry: SystemTelemetry;
  isSpeaking: boolean;
  isListening: boolean;
  onAskJarvis: (prompt: string) => void;
}

export const HolographicDashboard: React.FC<HolographicDashboardProps> = ({
  theme,
  telemetry,
  isSpeaking,
  isListening,
  onAskJarvis,
}) => {
  const [currentTime, setCurrentTime] = useState('');
  const [currentDate, setCurrentDate] = useState('');
  const [batteryLevel, setBatteryLevel] = useState(88);
  const [activeNode, setActiveNode] = useState<string | null>('Neural Matrix');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(now.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      setCurrentDate(now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);

    // Battery API if supported
    if (typeof navigator !== 'undefined' && (navigator as any).getBattery) {
      (navigator as any).getBattery().then((bat: any) => {
        setBatteryLevel(Math.round(bat.level * 100));
        bat.addEventListener('levelchange', () => {
          setBatteryLevel(Math.round(bat.level * 100));
        });
      });
    }

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="w-full rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border border-cyan-500/50 p-4 sm:p-6 shadow-[0_0_35px_rgba(6,182,212,0.25)] relative overflow-hidden hud-bracket">
      {/* Background holographic grid scanlines */}
      <div className="absolute inset-0 hud-scanline pointer-events-none opacity-40" />

      {/* Top Header Bar inside Dashboard */}
      <div className="flex flex-wrap items-center justify-between border-b border-cyan-800/60 pb-3 mb-4 z-10 relative">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-cyan-400 animate-ping" />
          <span className="font-hud text-xs sm:text-sm font-bold text-white tracking-widest">
            STARK HOLOGRAPHIC DASHBOARD v8.5
          </span>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono-tech text-cyan-300">
          <div className="flex items-center gap-1.5 bg-cyan-950/60 px-2.5 py-1 rounded border border-cyan-800">
            <Calendar className="w-3.5 h-3.5 text-cyan-400" />
            <span>{currentDate}</span>
          </div>
          <div className="flex items-center gap-1.5 bg-cyan-950/60 px-2.5 py-1 rounded border border-cyan-800">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-white font-bold">{currentTime}</span>
          </div>
        </div>
      </div>

      {/* Main Ultra-Wide Dashboard Grid (matching reference image) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center z-10 relative">
        
        {/* Left Data Panels (Calendar, Tasks, System Stats) */}
        <div className="lg:col-span-4 flex flex-col gap-3 font-mono-tech text-xs">
          {/* Panel 1: Live Telemetry */}
          <div className="p-3 rounded-xl bg-black/60 border border-cyan-900/80 backdrop-blur-md flex flex-col gap-2 hover:border-cyan-500/60 transition-colors">
            <div className="flex items-center justify-between text-cyan-400 font-bold border-b border-cyan-900 pb-1">
              <span className="flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> NEURAL TELEMETRY</span>
              <span className="text-[10px] text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded">ONLINE</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center justify-between bg-cyan-950/30 p-1.5 rounded">
                <span className="text-cyan-300/70">Core Temp:</span>
                <span className="text-white font-bold">{telemetry.coreTempK} K</span>
              </div>
              <div className="flex items-center justify-between bg-cyan-950/30 p-1.5 rounded">
                <span className="text-cyan-300/70">Reactor:</span>
                <span className="text-white font-bold">{telemetry.reactorOutputGigaWatts} GW</span>
              </div>
              <div className="flex items-center justify-between bg-cyan-950/30 p-1.5 rounded">
                <span className="text-cyan-300/70">Shields:</span>
                <span className="text-emerald-400 font-bold">{telemetry.shieldIntegrityPct}%</span>
              </div>
              <div className="flex items-center justify-between bg-cyan-950/30 p-1.5 rounded">
                <span className="text-cyan-300/70">Protocol:</span>
                <span className="text-cyan-300 font-bold">{telemetry.currentProtocol}</span>
              </div>
            </div>
          </div>

          {/* Panel 2: Device & Environment Status */}
          <div className="p-3 rounded-xl bg-black/60 border border-cyan-900/80 backdrop-blur-md flex flex-col gap-2 hover:border-cyan-500/60 transition-colors">
            <div className="flex items-center justify-between text-cyan-400 font-bold border-b border-cyan-900 pb-1">
              <span className="flex items-center gap-1.5"><Wifi className="w-3.5 h-3.5" /> DEVICE STATUS</span>
              <span className="text-white font-bold text-[11px]">{batteryLevel}% BATTERY</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-cyan-200">
              <span className="flex items-center gap-1"><Battery className="w-3.5 h-3.5 text-cyan-400" /> Power State:</span>
              <span className="text-emerald-400 font-bold">STABLE (AC Connected)</span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-cyan-200">
              <span className="flex items-center gap-1"><Database className="w-3.5 h-3.5 text-cyan-400" /> Quantum Bandwidth:</span>
              <span className="text-cyan-400 font-bold">{telemetry.quantumBandwidthGbps} Gbps</span>
            </div>
          </div>
        </div>

        {/* Center: Natural Human Hologram Avatar (matching reference photo) */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center relative py-6">
          {/* Ambient Hologram Glow */}
          <div className="absolute w-56 h-56 rounded-full bg-cyan-500/25 filter blur-3xl animate-pulse" />

          {/* Hologram Projector Ring on Desk */}
          <div className="absolute bottom-2 w-36 h-8 rounded-full bg-cyan-950/80 border border-cyan-400/60 shadow-[0_0_20px_rgba(6,182,212,0.8)] flex items-center justify-center">
            <span className="w-6 h-1.5 rounded-full bg-cyan-400 animate-ping" />
          </div>

          {/* Natural Human Hologram SVG Graphic */}
          <div className="relative z-10 flex flex-col items-center group cursor-pointer" onClick={() => onAskJarvis("Jarvis, report your current neural avatar status.")}>
            <svg
              viewBox="0 0 240 300"
              className="w-48 h-60 sm:w-56 sm:h-72 drop-shadow-[0_0_25px_rgba(6,182,212,0.85)] transition-transform duration-500 hover:scale-105"
            >
              {/* Outer Hologram Projected Rays */}
              <path d="M120 280 L20 40 M120 280 L220 40" stroke="#06b6d4" strokeWidth="0.5" strokeDasharray="3 3" opacity="0.4" />

              {/* Natural Human Silhouette Wireframe (Head, shoulders, torso, arms) */}
              <g fill="none" stroke="#22d3ee" strokeWidth="1.2" opacity="0.95">
                {/* Head */}
                <ellipse cx="120" cy="55" rx="18" ry="22" fill="#06b6d4" fillOpacity="0.15" stroke="#38bdf8" strokeWidth="1.5" />
                {/* Neck */}
                <path d="M112 77 L112 88 L128 88 L128 77 Z" fill="#06b6d4" fillOpacity="0.2" />
                {/* Shoulders & Bust */}
                <path d="M75 110 C 90 95, 110 90, 120 90 C 130 90, 150 95, 165 110 C 180 125, 185 145, 175 160 C 165 140, 145 130, 120 130 C 95 130, 75 140, 65 160 C 55 145, 60 125, 75 110 Z" fill="#06b6d4" fillOpacity="0.25" stroke="#38bdf8" strokeWidth="1.5" />
                
                {/* Torso */}
                <path d="M80 160 L92 240 L148 240 L160 160 Z" fill="#06b6d4" fillOpacity="0.15" stroke="#06b6d4" strokeWidth="1" />

                {/* Raised Holographic Arm pointing (like reference image) */}
                <path d="M165 115 C 190 130, 210 125, 220 120" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
                <circle cx="220" cy="120" r="3.5" fill="#22d3ee" className="animate-ping" />

                {/* Floating Neural Nodes / Data Dots */}
                <circle cx="120" cy="140" r="4" fill="#ffffff" stroke="#06b6d4" strokeWidth="2" />
                <circle cx="95" cy="180" r="2.5" fill="#38bdf8" />
                <circle cx="145" cy="180" r="2.5" fill="#38bdf8" />
                
                {/* Connection lines to UI */}
                <line x1="120" y1="140" x2="60" y2="120" stroke="#06b6d4" strokeWidth="1" strokeDasharray="2 2" />
                <line x1="120" y1="55" x2="180" y2="70" stroke="#06b6d4" strokeWidth="1" strokeDasharray="2 2" />
                <line x1="165" y1="120" x2="200" y2="100" stroke="#06b6d4" strokeWidth="1" strokeDasharray="2 2" />
              </g>
            </svg>

            {/* Floating Holographic Node Labels */}
            <div className="absolute top-2 left-0 bg-cyan-950/80 border border-cyan-400/60 px-2 py-0.5 rounded text-[9px] font-mono-tech text-cyan-200 shadow-md">
              [SYSTEM: ACTIVE]
            </div>
            <div className="absolute top-10 right-0 bg-cyan-950/80 border border-cyan-400/60 px-2 py-0.5 rounded text-[9px] font-mono-tech text-cyan-200 shadow-md">
              [NEURAL SYNC: 99.8%]
            </div>
          </div>
        </div>

        {/* Right Data Panels (AI Activity, Quick Prompts, Protocols) */}
        <div className="lg:col-span-4 flex flex-col gap-3 font-mono-tech text-xs">
          {/* Panel 3: AI Activity Status */}
          <div className="p-3 rounded-xl bg-black/60 border border-cyan-900/80 backdrop-blur-md flex flex-col gap-2 hover:border-cyan-500/60 transition-colors">
            <div className="flex items-center justify-between text-cyan-400 font-bold border-b border-cyan-900 pb-1">
              <span className="flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-spin" /> AI NEURAL ACTIVITY</span>
              <span className="text-[10px] text-cyan-300">GEMINI 3.8</span>
            </div>
            <p className="text-[11px] text-cyan-200 leading-relaxed">
              {isSpeaking ? 'Jarvis is speaking out loud with neural voice synthesis...' : isListening ? 'Listening for voice command...' : 'Standing by for user directive, Sir.'}
            </p>
          </div>

          {/* Panel 4: Quick Action Nodes */}
          <div className="p-3 rounded-xl bg-black/60 border border-cyan-900/80 backdrop-blur-md flex flex-col gap-2">
            <div className="text-cyan-400 font-bold border-b border-cyan-900 pb-1 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> STARK PROTOCOLS
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onAskJarvis("Execute House Party Protocol")}
                className="px-2.5 py-1.5 rounded bg-cyan-950/60 border border-cyan-800 text-[11px] text-cyan-200 hover:text-white hover:border-cyan-400 transition-all text-left truncate"
              >
                🚀 House Party
              </button>
              <button
                onClick={() => onAskJarvis("Execute Aegis Shield Protocol")}
                className="px-2.5 py-1.5 rounded bg-cyan-950/60 border border-cyan-800 text-[11px] text-cyan-200 hover:text-white hover:border-cyan-400 transition-all text-left truncate"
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
