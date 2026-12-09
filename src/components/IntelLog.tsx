import React, { useState, useEffect } from 'react';
import { MissionNote, ThemeColor } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import {
  FileText,
  Plus,
  Trash2,
  CheckSquare,
  Square,
  Sparkles,
  AlertCircle,
  Tag,
} from 'lucide-react';

interface IntelLogProps {
  theme: ThemeColor;
  onAskJarvisAboutNotes: (notes: MissionNote[]) => void;
}

const STORAGE_KEY = 'jarvis_stark_mission_notes_v1';

const DEFAULT_NOTES: MissionNote[] = [
  {
    id: 'note-1',
    title: 'Mark LXXXV Armor Nanotech Calibration',
    content: 'Review vibrational dampening on flight stabilisers and calibrate repulsor emitters.',
    category: 'tactical',
    priority: 'high',
    createdAt: '08:30 AM',
    completed: false,
  },
  {
    id: 'note-2',
    title: 'Clean Energy Grid Synchronization',
    content: 'Connect the new Arc Reactor distribution node to the city clean energy grid.',
    category: 'intel',
    priority: 'medium',
    createdAt: '10:15 AM',
    completed: true,
  },
  {
    id: 'note-3',
    title: 'Deep Space Orbital Sweep',
    content: 'Check satellite telemetry for anomalous gamma bursts in quadrant 4.',
    category: 'reminder',
    priority: 'low',
    createdAt: '11:45 AM',
    completed: false,
  },
];

export const IntelLog: React.FC<IntelLogProps> = ({ theme, onAskJarvisAboutNotes }) => {
  const [notes, setNotes] = useState<MissionNote[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_NOTES;
  });

  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newCategory, setNewCategory] = useState<'tactical' | 'intel' | 'reminder'>('tactical');
  const [newPriority, setNewPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [activeFilter, setActiveFilter] = useState<'all' | 'tactical' | 'intel' | 'reminder'>('all');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {}
  }, [notes]);

  const handleToggleComplete = (id: string) => {
    soundFx.playConfirm();
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, completed: !n.completed } : n))
    );
  };

  const handleDelete = (id: string) => {
    soundFx.playClick();
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    soundFx.playConfirm();
    const newNote: MissionNote = {
      id: `note-${Date.now()}`,
      title: newTitle.trim(),
      content: newContent.trim(),
      category: newCategory,
      priority: newPriority,
      createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      completed: false,
    };

    setNotes([newNote, ...notes]);
    setNewTitle('');
    setNewContent('');
    setIsAdding(false);
  };

  const handleAnalyzeNotes = () => {
    soundFx.playJarvisChime();
    onAskJarvisAboutNotes(notes);
  };

  const filteredNotes = notes.filter((n) => {
    if (activeFilter === 'all') return true;
    return n.category === activeFilter;
  });

  return (
    <div className="rounded-xl bg-slate-950/70 backdrop-blur-md p-4 flex flex-col gap-3 hud-bracket hud-border relative overflow-hidden">
      {/* Scanline overlay */}
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider">
            MISSION INTEL & DIRECTIVES
          </h2>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleAnalyzeNotes}
            className="flex items-center gap-1 px-2 py-1 rounded bg-cyan-950/60 border border-cyan-700/60 hover:border-cyan-400 text-[10px] font-mono-tech text-cyan-300 hover:text-white transition-all"
            title="Ask J.A.R.V.I.S. to analyze and prioritize directives"
          >
            <Sparkles className="w-3 h-3 text-cyan-400" />
            <span className="hidden sm:inline">AI AUDIT</span>
          </button>

          <button
            onClick={() => {
              soundFx.playClick();
              setIsAdding(!isAdding);
            }}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-cyan-500 text-black font-mono-tech font-bold text-[11px] hover:bg-cyan-400 transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>NEW</span>
          </button>
        </div>
      </div>

      {/* Category filter pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto text-[10px] font-mono-tech pb-1">
        {(['all', 'tactical', 'intel', 'reminder'] as const).map((cat) => (
          <button
            key={cat}
            onClick={() => {
              soundFx.playClick();
              setActiveFilter(cat);
            }}
            className={`px-2 py-0.5 rounded uppercase transition-colors ${
              activeFilter === cat
                ? 'bg-cyan-900/60 text-white font-bold border border-cyan-500'
                : 'text-cyan-400/70 hover:text-cyan-200 bg-black/30 border border-transparent'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Add Directive Form */}
      {isAdding && (
        <form
          onSubmit={handleCreateNote}
          className="p-3 rounded-lg bg-black/60 border border-cyan-700/60 flex flex-col gap-2 font-mono-tech text-xs"
        >
          <input
            type="text"
            placeholder="Mission title / Directive..."
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-cyan-950/30 border border-cyan-800 text-white placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400"
            autoFocus
          />
          <textarea
            rows={2}
            placeholder="Tactical details, specifications, or notes..."
            value={newContent}
            onChange={(e) => setNewContent(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-cyan-950/30 border border-cyan-800 text-white placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400 text-xs"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as any)}
                className="px-2 py-1 rounded bg-black border border-cyan-800 text-cyan-300 text-[10px]"
              >
                <option value="tactical">Tactical</option>
                <option value="intel">Intel</option>
                <option value="reminder">Reminder</option>
              </select>

              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as any)}
                className="px-2 py-1 rounded bg-black border border-cyan-800 text-cyan-300 text-[10px]"
              >
                <option value="low">Low Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="high">High Priority</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsAdding(false)}
                className="px-2 py-1 rounded text-cyan-400/80 hover:text-white text-[11px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded bg-cyan-500 text-black font-bold text-[11px] hover:bg-cyan-400"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Directives List */}
      <div className="space-y-2 max-h-60 overflow-y-auto pr-1 font-mono-tech text-xs">
        {filteredNotes.length === 0 ? (
          <div className="p-4 text-center text-cyan-600 text-xs">
            No directives matching filter. Create one above.
          </div>
        ) : (
          filteredNotes.map((note) => (
            <div
              key={note.id}
              className={`p-2.5 rounded-lg border transition-all flex items-start justify-between gap-2 ${
                note.completed
                  ? 'bg-black/20 border-gray-800 opacity-60'
                  : 'bg-black/40 border-cyan-900/60 hover:border-cyan-700/80'
              }`}
            >
              <div className="flex items-start gap-2 flex-1">
                <button
                  onClick={() => handleToggleComplete(note.id)}
                  className="mt-0.5 text-cyan-400 hover:text-white"
                >
                  {note.completed ? (
                    <CheckSquare className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <Square className="w-4 h-4 text-cyan-500" />
                  )}
                </button>

                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-semibold ${
                        note.completed ? 'line-through text-gray-400' : 'text-white'
                      }`}
                    >
                      {note.title}
                    </span>
                    <span
                      className={`text-[9px] px-1 rounded uppercase ${
                        note.priority === 'high'
                          ? 'bg-red-950 text-red-400'
                          : note.priority === 'medium'
                          ? 'bg-amber-950 text-amber-400'
                          : 'bg-cyan-950 text-cyan-400'
                      }`}
                    >
                      {note.priority}
                    </span>
                  </div>

                  {note.content && (
                    <p
                      className={`text-[11px] mt-0.5 ${
                        note.completed ? 'text-gray-500' : 'text-cyan-300/80'
                      }`}
                    >
                      {note.content}
                    </p>
                  )}

                  <div className="flex items-center gap-2 mt-1 text-[9px] text-cyan-500/70">
                    <span>{note.createdAt}</span>
                    <span>•</span>
                    <span className="uppercase">{note.category}</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => handleDelete(note.id)}
                className="text-gray-500 hover:text-red-400 p-1 rounded hover:bg-red-950/40 transition-colors"
                title="Delete note"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
