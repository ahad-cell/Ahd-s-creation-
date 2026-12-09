import React, { useState, useEffect } from 'react';
import { ThemeColor } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import { Brain, Plus, Trash2, Sparkles, Check, Database } from 'lucide-react';

interface MemoryCoreProps {
  theme: ThemeColor;
  longTermMemory: string[];
  onUpdateMemory: (newMemory: string[]) => void;
  onAskJarvis: (prompt: string) => void;
}

const MEMORY_STORAGE_KEY = 'jarvis_stark_long_term_memory_v1';

export const MemoryCore: React.FC<MemoryCoreProps> = ({
  theme,
  longTermMemory,
  onUpdateMemory,
  onAskJarvis,
}) => {
  const [newFact, setNewFact] = useState('');
  const [addedFlash, setAddedFlash] = useState(false);

  const handleAddFact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFact.trim()) return;

    soundFx.playConfirm();
    const updated = [newFact.trim(), ...longTermMemory];
    onUpdateMemory(updated);
    setNewFact('');
    setAddedFlash(true);
    setTimeout(() => setAddedFlash(false), 2000);
  };

  const handleDeleteFact = (index: number) => {
    soundFx.playClick();
    const updated = longTermMemory.filter((_, i) => i !== index);
    onUpdateMemory(updated);
  };

  const handleClearAll = () => {
    soundFx.playAlert();
    if (window.confirm('Sir, are you sure you want to purge long-term neural memory?')) {
      onUpdateMemory([]);
    }
  };

  return (
    <div className="rounded-xl bg-slate-950/70 backdrop-blur-md p-4 flex flex-col gap-3 hud-bracket hud-border relative overflow-hidden">
      {/* Decorative scanline overlay */}
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-cyan-400 animate-pulse" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider">
            QUANTUM MEMORY CORE (LONG-TERM)
          </h2>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono-tech text-cyan-300">
          <Database className="w-3 h-3 text-cyan-400" />
          <span>{longTermMemory.length} FACTS STORED</span>
        </div>
      </div>

      <p className="text-[11px] font-mono-tech text-cyan-300/80 leading-relaxed">
        Sir, yeh neural memory bank aapki baatein, pasand, aur zaroori jankari hamesha yaad rakhta hai (chahe aap page refresh karein). Aap yahan naye facts add kar sakte hain ya chat mein bol sakte hain: <strong className="text-white">"Jarvis, yaad rakho ki..."</strong>
      </p>

      {/* Add Fact Form */}
      <form onSubmit={handleAddFact} className="flex gap-2">
        <input
          type="text"
          placeholder="Yahan yaad rakhne layak baat likhein (e.g., Mera naam Aman hai)..."
          value={newFact}
          onChange={(e) => setNewFact(e.target.value)}
          className="flex-1 px-3 py-1.5 rounded bg-black/60 border border-cyan-800 text-cyan-100 text-xs font-mono-tech placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          className="px-3 py-1.5 rounded bg-cyan-500 text-black font-bold text-xs font-mono-tech hover:bg-cyan-400 flex items-center gap-1 shrink-0 shadow-[0_0_10px_rgba(6,182,212,0.4)]"
        >
          {addedFlash ? <Check className="w-3.5 h-3.5 text-black" /> : <Plus className="w-3.5 h-3.5" />}
          <span>YAAD RAKHO</span>
        </button>
      </form>

      {/* Memory List */}
      <div className="space-y-2 max-h-52 overflow-y-auto pr-1 font-mono-tech text-xs">
        {longTermMemory.length === 0 ? (
          <div className="p-4 text-center text-cyan-600 text-xs font-mono-tech">
            Long-term memory is currently empty. Add facts above or teach Jarvis in chat.
          </div>
        ) : (
          longTermMemory.map((fact, idx) => (
            <div
              key={idx}
              className="p-2.5 rounded-lg bg-black/40 border border-cyan-900/60 hover:border-cyan-700/80 transition-all flex items-start justify-between gap-2"
            >
              <div className="flex items-start gap-2 flex-1">
                <span className="text-cyan-400 font-bold shrink-0">#{idx + 1}</span>
                <span className="text-cyan-100 text-xs leading-relaxed">{fact}</span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={() => {
                    soundFx.playJarvisChime();
                    onAskJarvis(`Jarvis, mujhe is memory ke baare mein aur batao: "${fact}"`);
                  }}
                  className="p-1 rounded bg-cyan-950/60 border border-cyan-800 text-cyan-300 hover:text-white hover:border-cyan-400 transition-colors"
                  title="Ask Jarvis about this fact"
                >
                  <Sparkles className="w-3 h-3 text-cyan-400" />
                </button>
                <button
                  onClick={() => handleDeleteFact(idx)}
                  className="p-1 rounded bg-red-950/40 border border-red-900/60 text-red-400 hover:text-red-300 transition-colors"
                  title="Delete memory"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {longTermMemory.length > 0 && (
        <div className="flex justify-end pt-1">
          <button
            onClick={handleClearAll}
            className="text-[10px] font-mono-tech text-red-400/80 hover:text-red-400 transition-colors underline"
          >
            Purge All Long-Term Memory
          </button>
        </div>
      )}
    </div>
  );
};
