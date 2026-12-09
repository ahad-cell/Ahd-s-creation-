import React, { useState, useEffect } from 'react';
import { ThemeColor, SystemTelemetry } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import {
  ShieldCheck,
  Zap,
  Thermometer,
  Cpu,
  Wifi,
  Radio,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';

interface TelemetryPanelProps {
  telemetry: SystemTelemetry;
  theme: ThemeColor;
  onRunDiagnostics: () => void;
  onRunSelfHeal?: () => void;
  firmwareVersion?: string;
  lastHealTime?: string;
}

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({
  telemetry,
  theme,
  onRunDiagnostics,
  firmwareVersion = 'STARK-OS v4.9.1',
  lastHealTime,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [historyPoints, setHistoryPoints] = useState<number[]>([40, 48, 45, 60, 58, 65, 70, 68, 72, 75]);

  useEffect(() => {
    const interval = setInterval(() => {
      setHistoryPoints((prev) => {
        const next = Math.floor(Math.random() * 25) + 55;
        return [...prev.slice(1), next];
      });
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleScanClick = () => {
    setIsScanning(true);
    soundFx.playPowerUp();
    onRunDiagnostics();
    setTimeout(() => {
      setIsScanning(false);
      soundFx.playConfirm();
    }, 2200);
  };

  const getBorderColor = () => {
    switch (theme) {
      case 'crimson':
        return 'hud-border-crimson';
      case 'emerald':
        return 'hud-border-emerald';
      case 'amber':
        return 'hud-border-amber';
      case 'lightning_gold':
        return 'hud-border-lightning-gold';
      default:
        return 'hud-border';
    }
  };

  return (
    <div
      className={`rounded-xl hud-glass-panel hud-energy-line p-4 flex flex-col gap-4 hud-bracket ${getBorderColor()} relative overflow-hidden`}
    >
      {/* Decorative scanline and micro-grid overlay */}
      <div className="absolute inset-0 hud-holo-grid pointer-events-none opacity-35" />
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2 relative z-10">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider hud-neon-text">
            SYSTEM TELEMETRY
          </h2>
        </div>
        <button
          onClick={handleScanClick}
          disabled={isScanning}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-cyan-950/65 border border-cyan-500/60 hover:border-[#00f0ff] shadow-[0_0_12px_rgba(0,240,255,0.18)] text-[11px] font-mono-tech text-cyan-200 hover:text-white transition-all hover:bg-cyan-900/50 disabled:opacity-50 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${isScanning ? 'animate-spin text-cyan-400' : ''}`} />
          <span>{isScanning ? 'SCANNING...' : 'DIAGNOSTIC'}</span>
        </button>
      </div>

      {/* Key Metric Gauges */}
      <div className="grid grid-cols-2 gap-3 relative z-10">
        {/* Core Output */}
        <div className="p-2.5 rounded-lg bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_14px_rgba(0,240,255,0.06)] flex flex-col justify-between">
          <div className="flex items-center justify-between text-cyan-400/80 text-[10px] font-mono-tech">
            <span className="flex items-center gap-1">
              <Zap className="w-3 h-3 text-cyan-400" /> ARC POWER
            </span>
            <span className="text-emerald-400">NOMINAL</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-hud font-bold text-lg sm:text-xl text-white tabular-nums">
              {telemetry.reactorOutputGigaWatts.toFixed(2)}
            </span>
            <span className="text-[10px] font-mono-tech text-cyan-400">GW/s</span>
          </div>
          <div className="w-full bg-cyan-950/90 h-1.5 rounded-full mt-1.5 overflow-hidden">
            <div
              className="bg-[#00f0ff] hud-neon-bar h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (telemetry.reactorOutputGigaWatts / 5) * 100)}%` }}
            />
          </div>
        </div>

        {/* Shield Integrity */}
        <div className="p-2.5 rounded-lg bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_14px_rgba(0,240,255,0.06)] flex flex-col justify-between">
          <div className="flex items-center justify-between text-cyan-400/80 text-[10px] font-mono-tech">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-cyan-400" /> DEFENSE GRID
            </span>
            <span className="text-cyan-300 font-bold">{telemetry.defenseStatus}</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-hud font-bold text-lg sm:text-xl text-white tabular-nums">
              {telemetry.shieldIntegrityPct.toFixed(1)}
            </span>
            <span className="text-[10px] font-mono-tech text-cyan-400">%</span>
          </div>
          <div className="w-full bg-cyan-950/90 h-1.5 rounded-full mt-1.5 overflow-hidden">
            <div
              className="bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.65)] h-full rounded-full transition-all duration-500"
              style={{ width: `${telemetry.shieldIntegrityPct}%` }}
            />
          </div>
        </div>

        {/* Synaptic AI Neural Load */}
        <div className="p-2.5 rounded-lg bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_14px_rgba(0,240,255,0.06)] flex flex-col justify-between">
          <div className="flex items-center justify-between text-cyan-400/80 text-[10px] font-mono-tech">
            <span className="flex items-center gap-1">
              <Cpu className="w-3 h-3 text-cyan-400" /> SYNAPTIC LOAD
            </span>
            <span className="text-cyan-300">GEMINI 4 + 3.8</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-hud font-bold text-lg sm:text-xl text-white tabular-nums">
              {telemetry.synapticLoadPct}
            </span>
            <span className="text-[10px] font-mono-tech text-cyan-400">%</span>
          </div>
          <div className="w-full bg-cyan-950/90 h-1.5 rounded-full mt-1.5 overflow-hidden">
            <div
              className="bg-sky-400 hud-neon-bar h-full rounded-full transition-all duration-500"
              style={{ width: `${telemetry.synapticLoadPct}%` }}
            />
          </div>
        </div>

        {/* Core Temperature */}
        <div className="p-2.5 rounded-lg bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_14px_rgba(0,240,255,0.06)] flex flex-col justify-between">
          <div className="flex items-center justify-between text-cyan-400/80 text-[10px] font-mono-tech">
            <span className="flex items-center gap-1">
              <Thermometer className="w-3 h-3 text-cyan-400" /> PALLADIUM CORE
            </span>
            <span className="text-emerald-400">STABLE</span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span className="font-hud font-bold text-lg sm:text-xl text-white tabular-nums">
              {telemetry.coreTempK}
            </span>
            <span className="text-[10px] font-mono-tech text-cyan-400">KELVIN</span>
          </div>
          <div className="w-full bg-cyan-950/90 h-1.5 rounded-full mt-1.5 overflow-hidden">
            <div
              className="bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.65)] h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, (telemetry.coreTempK / 500) * 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Mini Real-time Synapse Wave Graph */}
      <div className="p-2.5 rounded-lg bg-[#020817]/75 border border-cyan-500/35 shadow-[inset_0_0_14px_rgba(0,240,255,0.06)] relative z-10">
        <div className="flex items-center justify-between text-[10px] font-mono-tech text-cyan-400/80 mb-1.5">
          <span className="flex items-center gap-1">
            <Radio className="w-3 h-3 text-cyan-400 animate-pulse" /> NEURAL SYNAPSE WAVEFORM
          </span>
          <span className="text-white tabular-nums">QUANTUM: {telemetry.quantumBandwidthGbps} Gbps</span>
        </div>
        <div className="h-10 w-full flex items-end gap-1">
          {historyPoints.map((val, idx) => (
            <div
              key={idx}
              className="flex-1 bg-gradient-to-t from-cyan-900 via-sky-500 to-[#00f0ff] shadow-[0_0_8px_rgba(0,240,255,0.35)] rounded-t-sm transition-all duration-300"
              style={{ height: `${val}%` }}
            />
          ))}
        </div>
      </div>

      {/* Status Badges */}
      <div className="grid grid-cols-2 gap-2 text-[10px] font-mono-tech">
        <div className="flex items-center gap-1.5 p-1.5 rounded bg-cyan-950/30 border border-cyan-900/40 text-cyan-300 truncate">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">FW: {firmwareVersion}</span>
        </div>
        <div className="flex items-center gap-1.5 p-1.5 rounded bg-emerald-950/30 border border-emerald-800/40 text-emerald-300 truncate">
          <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="truncate">
            {lastHealTime ? `HEALED: ${lastHealTime}` : 'AUTO-HEAL: ACTIVE'}
          </span>
        </div>
      </div>
    </div>
  );
};
