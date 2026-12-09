import React, { useState } from 'react';
import { ThemeColor } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import { Crosshair, Navigation, Satellite, Shield, Globe, MapPin } from 'lucide-react';

interface RadarScannerProps {
  theme: ThemeColor;
  onSelectTarget: (targetName: string, desc: string) => void;
  onScanLocation?: (loc: string) => void;
}

interface RadarBlip {
  id: string;
  name: string;
  distance: string;
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  type: 'satellite' | 'defense' | 'comm' | 'target';
  status: string;
}

export const RadarScanner: React.FC<RadarScannerProps> = ({
  theme,
  onSelectTarget,
  onScanLocation,
}) => {
  const [selectedBlip, setSelectedBlip] = useState<RadarBlip | null>(null);
  const [customLoc, setCustomLoc] = useState('');

  const blips: RadarBlip[] = [
    {
      id: 'blip-1',
      name: 'Stark Sat-IV (LEO Orbit)',
      distance: '340 km',
      x: 72,
      y: 28,
      type: 'satellite',
      status: 'Telemetry Stream Synchronized',
    },
    {
      id: 'blip-2',
      name: 'Veritas Server Node (Stark Tower)',
      distance: '12.4 km',
      x: 35,
      y: 65,
      type: 'comm',
      status: 'Quantum Encrypted Tunnel Active',
    },
    {
      id: 'blip-3',
      name: 'Sentry Drone Wing-9',
      distance: '4.8 km',
      x: 80,
      y: 75,
      type: 'defense',
      status: 'Combat Patrol Vector Nominal',
    },
    {
      id: 'blip-4',
      name: 'Target Sector 7G',
      distance: '18.2 km',
      x: 25,
      y: 30,
      type: 'target',
      status: 'Atmospheric Variance Detected',
    },
  ];

  const handleBlipClick = (blip: RadarBlip) => {
    soundFx.playConfirm();
    setSelectedBlip(blip);
    onSelectTarget(blip.name, `${blip.name} (${blip.distance}) - Status: ${blip.status}`);
  };

  const handleScanLocationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customLoc.trim()) return;
    soundFx.playPowerUp();
    if (onScanLocation) {
      onScanLocation(customLoc.trim());
    }
    setCustomLoc('');
  };

  const getThemeColor = () => {
    switch (theme) {
      case 'crimson':
        return '#ef4444';
      case 'emerald':
        return '#10b981';
      case 'amber':
        return '#f59e0b';
      case 'lightning_gold':
        return '#ffea00';
      default:
        return '#06b6d4';
    }
  };

  return (
    <div className="rounded-xl bg-slate-950/70 backdrop-blur-md p-4 flex flex-col gap-3 hud-bracket hud-border relative overflow-hidden">
      {/* Decorative scanline overlay */}
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2">
        <div className="flex items-center gap-2">
          <Crosshair className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider">
            RADAR & SATELLITE SCANNER
          </h2>
        </div>
        <div className="flex items-center gap-1 text-[10px] font-mono-tech text-emerald-400">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          <span>SWEEP ACTIVE</span>
        </div>
      </div>

      {/* Radar Hologram Viewport */}
      <div className="relative w-full aspect-square max-w-[260px] mx-auto rounded-full bg-gradient-to-b from-[#02131e] via-[#010810] to-[#000508] border border-cyan-500/40 overflow-hidden shadow-inner flex items-center justify-center">
        {/* Radar Range Rings */}
        <div className="absolute inset-4 rounded-full border border-cyan-500/20" />
        <div className="absolute inset-12 rounded-full border border-cyan-500/25" />
        <div className="absolute inset-20 rounded-full border border-cyan-500/30" />
        <div className="absolute inset-28 rounded-full border border-cyan-500/40" />

        {/* Crosshair lines */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-full h-px bg-cyan-500/30" />
          <div className="h-full w-px bg-cyan-500/30 absolute" />
        </div>

        {/* Diagonal guides */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-20">
          <div className="w-full h-px bg-cyan-400 rotate-45 transform" />
          <div className="w-full h-px bg-cyan-400 -rotate-45 transform" />
        </div>

        {/* Rotating Radar Sweep Cone */}
        <div
          className="absolute inset-0 rounded-full animate-radar pointer-events-none"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, transparent 300deg, ${getThemeColor()}33 340deg, ${getThemeColor()}88 360deg)`,
          }}
        />

        {/* Center Base / User Origin */}
        <div className="relative z-10 w-3 h-3 rounded-full bg-cyan-300 shadow-[0_0_8px_#22d3ee] flex items-center justify-center">
          <div className="w-1 h-1 rounded-full bg-black" />
        </div>

        {/* Blips */}
        {blips.map((blip) => (
          <button
            key={blip.id}
            onClick={() => handleBlipClick(blip)}
            className="absolute z-20 transform -translate-x-1/2 -translate-y-1/2 group transition-transform hover:scale-150"
            style={{ left: `${blip.x}%`, top: `${blip.y}%` }}
            title={`${blip.name} (${blip.distance})`}
          >
            <div className="relative flex items-center justify-center">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#f59e0b] animate-ping" />
              <span className="absolute w-2 h-2 rounded-full bg-cyan-300" />
            </div>
            {/* Blip Callout Label */}
            <div className="absolute left-3 -top-2 hidden group-hover:block bg-black/90 border border-cyan-500 px-2 py-0.5 rounded text-[9px] font-mono-tech text-white whitespace-nowrap z-30 shadow-xl">
              {blip.name}
            </div>
          </button>
        ))}

        {/* Compass Cardinal Points */}
        <span className="absolute top-1 text-[9px] font-mono-tech text-cyan-400/80">N</span>
        <span className="absolute bottom-1 text-[9px] font-mono-tech text-cyan-400/80">S</span>
        <span className="absolute left-1 text-[9px] font-mono-tech text-cyan-400/80">W</span>
        <span className="absolute right-1 text-[9px] font-mono-tech text-cyan-400/80">E</span>
      </div>

      {/* Selected Blip Detail Info */}
      {selectedBlip ? (
        <div className="p-2 rounded bg-cyan-950/40 border border-cyan-800/60 text-xs font-mono-tech">
          <div className="flex items-center justify-between text-cyan-300 font-bold">
            <span>{selectedBlip.name}</span>
            <span className="text-[10px] text-amber-400">{selectedBlip.distance}</span>
          </div>
          <p className="text-[10px] text-cyan-400/80 mt-0.5">{selectedBlip.status}</p>
        </div>
      ) : (
        <div className="text-[10px] font-mono-tech text-cyan-500/70 text-center">
          Click any radar blip to acquire telemetry target.
        </div>
      )}

      {/* Atmospheric Search Form */}
      <form onSubmit={handleScanLocationSubmit} className="flex gap-1.5 mt-1">
        <div className="relative flex-1">
          <MapPin className="absolute left-2 top-2 w-3.5 h-3.5 text-cyan-400/70" />
          <input
            type="text"
            placeholder="Scan city / coordinates..."
            value={customLoc}
            onChange={(e) => setCustomLoc(e.target.value)}
            className="w-full pl-7 pr-2 py-1.5 rounded bg-black/50 border border-cyan-800/60 text-xs font-mono-tech text-cyan-200 placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400"
          />
        </div>
        <button
          type="submit"
          className="px-2.5 py-1.5 rounded bg-cyan-950 border border-cyan-700/60 hover:border-cyan-400 text-xs font-mono-tech text-cyan-300 hover:bg-cyan-900/50 transition-colors flex items-center gap-1"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>SCAN</span>
        </button>
      </form>
    </div>
  );
};
