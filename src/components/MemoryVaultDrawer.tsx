import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Calendar,
  Clock,
  Database,
  Download,
  MessageSquare,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ConversationArchiveEntry,
  CoreFactEntry,
  CoreMemoryCategory,
  MemoryVaultStats,
  formatTimestampParts,
  jarvisMemoryVault,
} from '../services/jarvisMemoryVault';
import { soundFx } from '../services/soundFx';

interface MemoryVaultDrawerProps {
  open: boolean;
  onClose: () => void;
  onTestAbsence?: () => void;
}

const CATEGORIES: CoreMemoryCategory[] = [
  'personal',
  'preference',
  'goal',
  'plan',
  'rule',
  'code',
  'general',
];

export const MemoryVaultDrawer: React.FC<MemoryVaultDrawerProps> = ({
  open,
  onClose,
  onTestAbsence,
}) => {
  const [activeTab, setActiveTab] = useState<'archive' | 'facts'>('archive');
  const [coreFacts, setCoreFacts] = useState<CoreFactEntry[]>([]);
  const [conversations, setConversations] = useState<ConversationArchiveEntry[]>([]);
  const [stats, setStats] = useState<MemoryVaultStats>(() => jarvisMemoryVault.getStatsSync());

  const [searchQuery, setSearchQuery] = useState('');
  const [filteredFacts, setFilteredFacts] = useState<CoreFactEntry[] | null>(null);
  const [filteredConvs, setFilteredConvs] = useState<ConversationArchiveEntry[] | null>(null);

  const [newFactText, setNewFactText] = useState('');
  const [newFactCategory, setNewFactCategory] = useState<CoreMemoryCategory>('personal');
  const [statusBanner, setStatusBanner] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const refreshData = async () => {
    const [facts, convs] = await Promise.all([
      jarvisMemoryVault.getAllCoreFacts(),
      jarvisMemoryVault.getAllConversations(),
    ]);
    setCoreFacts(facts);
    setConversations(convs);
    setStats(jarvisMemoryVault.getStatsSync());
  };

  useEffect(() => {
    if (!open) return;
    void refreshData();
    const unsub = jarvisMemoryVault.subscribe(() => {
      void refreshData();
    });
    return unsub;
  }, [open]);

  // Smart search supporting keyword, date, relative days ("5 days ago", "yesterday"), and exact time ("3:45 PM")
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setFilteredFacts(null);
      setFilteredConvs(null);
      return;
    }

    let cancelled = false;
    const runSearch = async () => {
      // Extract optional date/time hints right out of the single unified search bar
      const timeMatch = trimmed.match(/\b(\d{1,2}[:.]\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm|baje))\b/i);
      const dateMatch = trimmed.match(
        /\b(\d{4}-\d{1,2}-\d{1,2}|today|aaj|yesterday|kal|parso|day\s+before\s+yesterday|last\s+week|\d+\s*(?:days?|din)\s*(?:ago|pehle)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i
      );

      let keywordOnly = trimmed;
      if (timeMatch) keywordOnly = keywordOnly.replace(timeMatch[0], ' ');
      if (dateMatch) keywordOnly = keywordOnly.replace(dateMatch[0], ' ');
      keywordOnly = keywordOnly.replace(/\s+/g, ' ').trim();

      const res = await jarvisMemoryVault.searchMemoryLogs({
        keyword: keywordOnly || undefined,
        dateOrDaysAgo: dateMatch ? dateMatch[0] : undefined,
        exactTime: timeMatch ? timeMatch[0] : undefined,
        limit: 120,
      });

      if (!cancelled) {
        setFilteredFacts(res.matchingCoreFacts);
        setFilteredConvs(res.matchingConversations);
      }
    };

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [searchQuery, coreFacts, conversations]);

  const displayedFacts = filteredFacts ?? coreFacts;
  const displayedConvs = useMemo(() => {
    const base = filteredConvs ?? conversations;
    // Show newest conversations at the top for fast inspection
    return [...base].sort((a, b) => b.timestamp - a.timestamp);
  }, [filteredConvs, conversations]);

  const flashBanner = (type: 'ok' | 'error', text: string) => {
    setStatusBanner({ type, text });
    window.setTimeout(() => {
      setStatusBanner((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleAddCoreFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFactText.trim()) return;
    soundFx.playConfirm();
    const { deduplicated } = await jarvisMemoryVault.saveCoreFact(newFactText.trim(), newFactCategory);
    setNewFactText('');
    flashBanner(
      'ok',
      deduplicated ? 'Already saved in Permanent Memory Vault.' : 'Core Fact permanently saved to IndexedDB + Mirror.'
    );
  };

  const handleExportBackup = async () => {
    try {
      soundFx.playConfirm();
      const json = await jarvisMemoryVault.exportBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const today = formatTimestampParts(Date.now()).date;
      const a = document.createElement('a');
      a.href = url;
      a.download = `jarvis-memory-vault-${today}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flashBanner(
        'ok',
        `Backup exported (${stats.coreFactsCount} facts + ${stats.conversationCount} logs).`
      );
    } catch {
      soundFx.playAlert();
      flashBanner('error', 'Failed to export backup JSON.');
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = await jarvisMemoryVault.importBackupJson(text);
      soundFx.playConfirm();
      flashBanner(
        'ok',
        `Restored ${result.importedFacts} core facts & ${result.importedConversations} archived messages!`
      );
    } catch (err: any) {
      soundFx.playAlert();
      flashBanner('error', err?.message || 'Invalid JARVIS Memory Vault JSON file.');
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm">
      {/* Backdrop click to close */}
      <div className="flex-1" onClick={onClose} />

      {/* Sleek Sci-Fi Stark HUD Slide-Over Drawer */}
      <aside className="relative w-full max-w-md sm:max-w-lg h-full bg-[#020914]/96 border-l border-[#00f0ff]/55 shadow-[-12px_0_40px_rgba(0,240,255,0.22)] flex flex-col overflow-hidden text-cyan-50">
        {/* Corner Accent Brackets */}
        <span className="pointer-events-none absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-[#00f0ff]" />
        <span className="pointer-events-none absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-[#00f0ff]" />

        {/* Drawer Header */}
        <div className="px-4 py-3.5 border-b border-[#00f0ff]/30 bg-[#031022]/90 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg border border-[#00f0ff]/60 bg-[#00f0ff]/10 flex items-center justify-center shrink-0">
              <Brain className="w-4 h-4 text-[#00f0ff]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-hud text-xs sm:text-sm font-bold tracking-[0.18em] text-white truncate">
                JARVIS MEMORY VAULT
              </h2>
              <p className="font-mono-tech text-[10px] text-cyan-300/75 flex items-center gap-1.5 truncate">
                <Database className="w-3 h-3 text-emerald-400 shrink-0" />
                <span>JarvisMemoryDB · {stats.storageMode}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Memory Vault"
            className="p-2 rounded-lg border border-cyan-500/35 bg-white/5 hover:bg-white/15 text-cyan-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Telemetry Counter Strip */}
        <div className="px-4 py-3 border-b border-cyan-500/20 bg-[#020c1b]/90 grid grid-cols-2 gap-2.5 shrink-0">
          <div className="rounded-lg border border-[#00f0ff]/30 bg-[#031329]/80 px-3 py-2 flex items-center justify-between">
            <div>
              <p className="font-mono-tech text-[10px] text-cyan-300/70 uppercase tracking-wider">
                Core Memories
              </p>
              <p className="font-hud text-lg font-bold text-[#00f0ff] tabular-nums">
                {stats.coreFactsCount}
              </p>
            </div>
            <Brain className="w-5 h-5 text-[#00f0ff]/45" />
          </div>

          <div className="rounded-lg border border-emerald-400/30 bg-[#031826]/80 px-3 py-2 flex items-center justify-between">
            <div>
              <p className="font-mono-tech text-[10px] text-emerald-300/75 uppercase tracking-wider">
                Timestamped Logs
              </p>
              <p className="font-hud text-lg font-bold text-emerald-300 tabular-nums">
                {stats.conversationCount}
              </p>
            </div>
            <MessageSquare className="w-5 h-5 text-emerald-400/45" />
          </div>
        </div>

        {/* Backup Export / Import Bar */}
        <div className="px-4 py-2.5 border-b border-cyan-500/20 bg-[#031022]/75 grid grid-cols-2 gap-2 shrink-0">
          <input
            ref={importInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-[#00f0ff]/55 bg-[#00f0ff]/12 hover:bg-[#00f0ff] text-[#00f0ff] hover:text-[#020914] font-hud text-[10px] sm:text-[11px] font-bold tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>EXPORT BACKUP (.JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-emerald-400/55 bg-emerald-500/12 hover:bg-emerald-400 text-emerald-300 hover:text-[#020914] font-hud text-[10px] sm:text-[11px] font-bold tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>IMPORT BACKUP</span>
          </button>
        </div>

        {statusBanner && (
          <div
            className={`mx-4 mt-2.5 px-3 py-2 rounded-lg border font-mono-tech text-[11px] flex items-center gap-2 shrink-0 ${
              statusBanner.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                : 'bg-red-500/15 border-red-400/50 text-red-200'
            }`}
          >
            {statusBanner.type === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-red-400" />
            )}
            <span>{statusBanner.text}</span>
          </div>
        )}

        {/* Search Bar + Mode Tabs */}
        <div className="px-4 pt-3 pb-2.5 border-b border-cyan-500/20 flex flex-col gap-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-cyan-400/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder='Search keyword, "yesterday", "5 days ago", "3:45 PM"...'
              className="w-full pl-9 pr-8 py-2 rounded-lg bg-[#031022] border border-cyan-500/40 focus:border-[#00f0ff] text-xs font-mono-tech text-white placeholder:text-cyan-400/45 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-cyan-400/70 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveTab('archive');
              }}
              className={`py-1.5 px-2.5 rounded-lg border font-hud text-[10px] font-bold tracking-wider transition-all cursor-pointer ${
                activeTab === 'archive'
                  ? 'bg-[#00f0ff]/20 border-[#00f0ff] text-[#00f0ff]'
                  : 'bg-white/5 border-white/10 text-cyan-200/65 hover:text-white'
              }`}
            >
              CONVERSATION LOGS ({displayedConvs.length})
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setActiveTab('facts');
              }}
              className={`py-1.5 px-2.5 rounded-lg border font-hud text-[10px] font-bold tracking-wider transition-all cursor-pointer ${
                activeTab === 'facts'
                  ? 'bg-[#00f0ff]/20 border-[#00f0ff] text-[#00f0ff]'
                  : 'bg-white/5 border-white/10 text-cyan-200/65 hover:text-white'
              }`}
            >
              CORE FACTS ({displayedFacts.length})
            </button>
          </div>
        </div>

        {/* Scrollable Content List */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {activeTab === 'facts' && (
            <>
              <form
                onSubmit={handleAddCoreFact}
                className="p-2.5 rounded-xl bg-[#031226]/90 border border-cyan-500/30 flex flex-col gap-2"
              >
                <input
                  type="text"
                  value={newFactText}
                  onChange={(e) => setNewFactText(e.target.value)}
                  placeholder="Manually pin a permanent fact, rule, or code..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#020914] border border-cyan-500/35 text-xs font-mono-tech text-white placeholder:text-cyan-400/45 focus:outline-none focus:border-[#00f0ff]"
                />
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={newFactCategory}
                    onChange={(e) => setNewFactCategory(e.target.value as CoreMemoryCategory)}
                    className="px-2.5 py-1 rounded-lg bg-[#020914] border border-cyan-500/35 text-[11px] font-mono-tech text-cyan-200 focus:outline-none"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} className="bg-[#020914]">
                        {cat.toUpperCase()}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={!newFactText.trim()}
                    className="px-3 py-1 rounded-lg bg-[#00f0ff]/20 hover:bg-[#00f0ff] border border-[#00f0ff] text-[#00f0ff] hover:text-[#020914] font-hud text-[10px] font-bold tracking-wider flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>SAVE FACT</span>
                  </button>
                </div>
              </form>

              {displayedFacts.length === 0 ? (
                <div className="py-10 text-center font-mono-tech text-xs text-cyan-300/60">
                  {searchQuery
                    ? 'No core facts match this search.'
                    : 'No permanent core facts yet. Just tell JARVIS "yaad rakhna..." anytime!'}
                </div>
              ) : (
                displayedFacts.map((fact) => (
                  <div
                    key={fact.id}
                    className="p-3 rounded-xl bg-[#031226]/85 border border-cyan-500/30 hover:border-[#00f0ff]/60 transition-colors flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#00f0ff]/15 border border-[#00f0ff]/40 font-mono-tech text-[9px] font-bold text-[#00f0ff] uppercase tracking-wider">
                        {fact.category}
                      </span>
                      <div className="flex items-center gap-2 text-[10px] font-mono-tech text-cyan-300/65 tabular-nums">
                        <span>
                          {fact.date} · {fact.time}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            void jarvisMemoryVault.deleteCoreFactById(fact.id);
                          }}
                          title="Delete fact"
                          className="text-cyan-400/50 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-mono-tech text-white leading-relaxed">{fact.fact}</p>
                  </div>
                ))
              )}
            </>
          )}

          {activeTab === 'archive' && (
            <>
              {displayedConvs.length === 0 ? (
                <div className="py-10 text-center font-mono-tech text-xs text-cyan-300/60">
                  {searchQuery
                    ? 'No timestamped conversations match your search.'
                    : 'Every conversation with JARVIS/FRIDAY will be permanently archived here with exact date & minute.'}
                </div>
              ) : (
                displayedConvs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`p-3 rounded-xl border transition-colors flex flex-col gap-1.5 ${
                      entry.role === 'user'
                        ? 'bg-emerald-950/25 border-emerald-500/30'
                        : 'bg-[#031226]/85 border-cyan-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono-tech">
                      <span
                        className={`font-bold tracking-wider uppercase ${
                          entry.role === 'user' ? 'text-emerald-300' : 'text-[#00f0ff]'
                        }`}
                      >
                        {entry.speaker}
                      </span>
                      <div className="flex items-center gap-2 text-cyan-300/70 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-cyan-400/65" />
                          {entry.date} ({entry.day.slice(0, 3)})
                        </span>
                        <span className="inline-flex items-center gap-1 text-[#00f0ff] font-bold">
                          <Clock className="w-3 h-3" />
                          {entry.time}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.playClick();
                            void jarvisMemoryVault.deleteConversationById(entry.id);
                          }}
                          title="Delete log"
                          className="text-cyan-400/45 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-mono-tech text-cyan-50/95 leading-relaxed whitespace-pre-wrap">
                      {entry.text}
                    </p>
                  </div>
                ))
              )}
            </>
          )}
        </div>

        {/* Subtle Companion Diagnostics Footer */}
        {onTestAbsence && (
          <div className="px-4 py-2 border-t border-cyan-500/20 bg-[#020c1b]/95 flex items-center justify-between gap-2 shrink-0">
            <span className="font-mono-tech text-[10px] text-cyan-400/55">
              PROACTIVE COMPANION ENGINE
            </span>
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onTestAbsence();
              }}
              title="Simulate >5 hour absence so JARVIS speaks the proactive check-in right away"
              className="px-2.5 py-1 rounded border border-cyan-500/35 bg-white/5 hover:bg-[#00f0ff]/15 hover:border-[#00f0ff]/70 font-mono-tech text-[10px] text-cyan-300/80 hover:text-[#00f0ff] tracking-wider transition-all cursor-pointer"
            >
              TEST ABSENCE
            </button>
          </div>
        )}
      </aside>
    </div>
  );
};
