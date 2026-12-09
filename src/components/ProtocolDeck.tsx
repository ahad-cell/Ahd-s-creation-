import React, { useState } from 'react';
import { StarkProtocol, ThemeColor } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import {
  Rocket,
  Shield,
  Zap,
  EyeOff,
  Flame,
  RadioTower,
  Play,
  CheckCircle,
  AlertOctagon,
} from 'lucide-react';

interface ProtocolDeckProps {
  theme: ThemeColor;
  activeProtocol: string;
  onExecuteProtocol: (protocol: StarkProtocol) => void;
}

export const PROTOCOLS_LIST: StarkProtocol[] = [
  {
    id: 'house_party',
    name: 'House Party Protocol',
    code: 'PROT-HP-01',
    description: 'Deploys all remote Iron Legion units and synchronizes flight vectors.',
    category: 'tactical',
    dangerLevel: 'high',
  },
  {
    id: 'aegis_shield',
    name: 'Aegis Shield Protocol',
    code: 'PROT-SH-02',
    description: 'Raises nanotech kinetic barrier shields to 100% capacity.',
    category: 'defense',
    dangerLevel: 'low',
  },
  {
    id: 'arc_overclock',
    name: 'Arc Core Overclock',
    code: 'PROT-OC-03',
    description: 'Channels 140% quantum power flux to repulsion and computational coils.',
    category: 'utility',
    dangerLevel: 'medium',
  },
  {
    id: 'stealth_cloak',
    name: 'Stealth Cloak Mode',
    code: 'PROT-ST-04',
    description: 'Suppresses thermal signature, optical refraction, and electromagnetic emissions.',
    category: 'defense',
    dangerLevel: 'low',
  },
  {
    id: 'sentry_mode',
    name: 'Sentry Defense Grid',
    code: 'PROT-SN-05',
    description: 'Engages automated 360° perimeter threat detection and repulsor tracking.',
    category: 'tactical',
    dangerLevel: 'medium',
  },
  {
    id: 'clean_slate',
    name: 'Clean Slate Protocol',
    code: 'PROT-CS-06',
    description: 'Purges mission cache and restores system to baseline standby parameters.',
    category: 'utility',
    dangerLevel: 'low',
  },
];

export const ProtocolDeck: React.FC<ProtocolDeckProps> = ({
  theme,
  activeProtocol,
  onExecuteProtocol,
}) => {
  const [executingId, setExecutingId] = useState<string | null>(null);

  const getIcon = (id: string) => {
    switch (id) {
      case 'house_party':
        return <Rocket className="w-4 h-4 text-amber-400" />;
      case 'aegis_shield':
        return <Shield className="w-4 h-4 text-cyan-400" />;
      case 'arc_overclock':
        return <Zap className="w-4 h-4 text-yellow-400" />;
      case 'stealth_cloak':
        return <EyeOff className="w-4 h-4 text-emerald-400" />;
      case 'sentry_mode':
        return <RadioTower className="w-4 h-4 text-red-400" />;
      case 'clean_slate':
      default:
        return <Flame className="w-4 h-4 text-purple-400" />;
    }
  };

  const handleExecute = (p: StarkProtocol) => {
    soundFx.playPowerUp();
    setExecutingId(p.id);
    onExecuteProtocol(p);
    setTimeout(() => {
      setExecutingId(null);
    }, 1500);
  };

  return (
    <div className="rounded-xl bg-slate-950/70 backdrop-blur-md p-4 flex flex-col gap-3 hud-bracket hud-border relative overflow-hidden">
      {/* Decorative scanline */}
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2">
        <div className="flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider">
            STARK PROTOCOLS
          </h2>
        </div>
        <span className="text-[10px] font-mono-tech text-cyan-400">
          AUTHORIZED ACCESS
        </span>
      </div>

      {/* Grid of Protocols */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {PROTOCOLS_LIST.map((protocol) => {
          const isActive = activeProtocol.toLowerCase().includes(protocol.id.replace('_', ' '));
          const isBusy = executingId === protocol.id;

          return (
            <div
              key={protocol.id}
              className={`p-2.5 rounded-lg border transition-all flex flex-col justify-between group ${
                isActive
                  ? 'bg-cyan-950/60 border-cyan-400 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                  : 'bg-black/40 border-cyan-900/60 hover:border-cyan-700/80 hover:bg-cyan-950/20'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-1.5">
                    {getIcon(protocol.id)}
                    <h3 className="font-hud text-xs font-semibold text-white tracking-wide">
                      {protocol.name}
                    </h3>
                  </div>
                  <span className="text-[9px] font-mono-tech text-cyan-500/80">
                    {protocol.code}
                  </span>
                </div>
                <p className="text-[11px] font-mono-tech text-cyan-300/70 line-clamp-2">
                  {protocol.description}
                </p>
              </div>

              <div className="mt-2.5 pt-2 border-t border-cyan-950/80 flex items-center justify-between">
                <span
                  className={`text-[9px] font-mono-tech px-1.5 py-0.5 rounded uppercase ${
                    protocol.dangerLevel === 'high'
                      ? 'bg-red-950/80 text-red-400 border border-red-800/40'
                      : protocol.dangerLevel === 'medium'
                      ? 'bg-amber-950/80 text-amber-400 border border-amber-800/40'
                      : 'bg-emerald-950/80 text-emerald-400 border border-emerald-800/40'
                  }`}
                >
                  {protocol.dangerLevel}
                </span>

                <button
                  onClick={() => handleExecute(protocol)}
                  disabled={isBusy}
                  className={`px-2 py-1 rounded text-[10px] font-mono-tech font-bold flex items-center gap-1 transition-all ${
                    isActive
                      ? 'bg-cyan-500 text-black hover:bg-cyan-400'
                      : 'bg-cyan-950/80 text-cyan-300 border border-cyan-700/60 hover:bg-cyan-900 hover:border-cyan-400'
                  }`}
                >
                  {isBusy ? (
                    <span>ENGAGING...</span>
                  ) : isActive ? (
                    <>
                      <CheckCircle className="w-3 h-3 text-black" />
                      <span>ENGAGED</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 fill-current" />
                      <span>EXECUTE</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
