import { EvolvingBondProfile, jarvisEvolutionEngine } from './jarvisEvolutionEngine';

export type CoreMemoryCategory =
  | 'personal'
  | 'preference'
  | 'goal'
  | 'rule'
  | 'code'
  | 'plan'
  | 'general';

export interface CoreFactEntry {
  id: string;
  fact: string;
  category: CoreMemoryCategory;
  date: string; // YYYY-MM-DD
  day: string; // e.g., Tuesday
  time: string; // hh:mm AM/PM
  time24: string; // HH:mm
  timestamp: number; // Unix ms
}

export interface ConversationArchiveEntry {
  id: string;
  role: 'user' | 'assistant';
  speaker: string; // 'Ahad' | 'JARVIS' | 'FRIDAY'
  text: string;
  date: string; // YYYY-MM-DD
  day: string; // e.g., Tuesday
  time: string; // hh:mm AM/PM
  time24: string; // HH:mm
  timestamp: number; // Unix ms
}

export interface MemoryVaultStats {
  coreFactsCount: number;
  conversationCount: number;
  storageMode: 'IndexedDB + Mirror' | 'LocalStorage Mirror';
  lastUpdatedAt: number | null;
}

export interface MemorySearchParams {
  keyword?: string;
  dateOrDaysAgo?: string;
  exactTime?: string;
  limit?: number;
}

export interface MemorySearchResult {
  querySummary: string;
  resolvedDate: string | null;
  resolvedTime: string | null;
  matchingCoreFacts: CoreFactEntry[];
  matchingConversations: ConversationArchiveEntry[];
  totalMatches: number;
}

export interface MemoryVaultBackupPayload {
  version: number;
  dbName: 'JarvisMemoryDB';
  exportedAt: string;
  coreFacts: CoreFactEntry[];
  conversationArchive: ConversationArchiveEntry[];
  evolutionProfile?: EvolvingBondProfile;
}

const DB_NAME = 'JarvisMemoryDB';
const DB_VERSION = 1;
const STORE_CORE_FACTS = 'coreFacts';
const STORE_CONVERSATION_ARCHIVE = 'conversationArchive';
const LOCAL_MIRROR_KEY = 'jarvis_memory_vault_mirror_v1';
const MAX_LOCAL_MIRROR_ARCHIVE = 500;

const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const HINDI_NUMBER_WORDS: Record<string, number> = {
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  char: 4,
  chaar: 4,
  four: 4,
  panch: 5,
  paanch: 5,
  five: 5,
  chhe: 6,
  cheh: 6,
  six: 6,
  saat: 7,
  seven: 7,
  aath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
};

export function formatTimestampParts(ts: number = Date.now()) {
  const d = new Date(ts);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const dayNum = String(d.getDate()).padStart(2, '0');
  const date = `${year}-${month}-${dayNum}`;
  const day = WEEKDAYS[d.getDay()] || 'Unknown';

  const hours24 = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const time = `${hours12}:${minutes} ${ampm}`;
  const time24 = `${String(hours24).padStart(2, '0')}:${minutes}`;

  return { date, day, time, time24, timestamp: ts };
}

function normalizeCategory(raw?: string): CoreMemoryCategory {
  const cleaned = (raw || '').trim().toLowerCase();
  if (cleaned.includes('pref') || cleaned.includes('like') || cleaned.includes('fav')) return 'preference';
  if (cleaned.includes('goal') || cleaned.includes('target') || cleaned.includes('dream')) return 'goal';
  if (cleaned.includes('rule') || cleaned.includes('always') || cleaned.includes('never')) return 'rule';
  if (cleaned.includes('code') || cleaned.includes('pass') || cleaned.includes('pin') || cleaned.includes('key')) return 'code';
  if (cleaned.includes('plan') || cleaned.includes('sched') || cleaned.includes('remind') || cleaned.includes('meeting')) return 'plan';
  if (cleaned.includes('person') || cleaned.includes('name') || cleaned.includes('family') || cleaned.includes('friend')) return 'personal';
  return 'general';
}

function parseRelativeOrAbsoluteDate(input?: string): string | null {
  if (!input || !input.trim()) return null;
  const lower = input.trim().toLowerCase();

  // Explicit YYYY-MM-DD
  const isoMatch = lower.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = lower.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  const now = new Date();
  const shiftDays = (delta: number): string => {
    const target = new Date(now);
    target.setDate(target.getDate() - delta);
    return formatTimestampParts(target.getTime()).date;
  };

  if (/\b(today|aaj|abhi)\b/.test(lower)) return shiftDays(0);
  if (/\b(day\s*before\s*yesterday|parso|parson)\b/.test(lower)) return shiftDays(2);
  if (/\b(yesterday|kal)\b/.test(lower)) return shiftDays(1);
  if (/\b(last\s*week|pichle\s*hafte|ek\s*hafta\s*pehle)\b/.test(lower)) return shiftDays(7);

  // Numeric "5 days ago" / "5 din pehle" / "3d"
  const numDaysMatch = lower.match(/\b(\d+)\s*(?:days?|din|d)\s*(?:ago|pehle|pahle|back)?\b/);
  if (numDaysMatch) {
    const days = parseInt(numDaysMatch[1], 10);
    if (!Number.isNaN(days) && days >= 0 && days <= 3650) {
      return shiftDays(days);
    }
  }

  // Word-number "paanch din pehle" / "five days ago"
  for (const [word, count] of Object.entries(HINDI_NUMBER_WORDS)) {
    const re = new RegExp(`\\b${word}\\s*(?:days?|din)\\s*(?:ago|pehle|pahle)?\\b`, 'i');
    if (re.test(lower)) {
      return shiftDays(count);
    }
  }

  // Weekday name (most recent occurrence within past 7 days)
  for (let i = 0; i < WEEKDAYS.length; i++) {
    const dayName = WEEKDAYS[i].toLowerCase();
    if (lower.includes(dayName)) {
      const todayDow = now.getDay();
      let diff = (todayDow - i + 7) % 7;
      if (diff === 0 && lower.includes('last')) diff = 7;
      return shiftDays(diff);
    }
  }

  // Try native Date parse as last resort (e.g. "Dec 2, 2026")
  const parsed = Date.parse(input);
  if (!Number.isNaN(parsed)) {
    return formatTimestampParts(parsed).date;
  }

  return null;
}

interface ParsedTimeQuery {
  display: string;
  hour12: number;
  minute: number | null;
  meridiem: 'AM' | 'PM' | null;
  minutes24Candidates: number[];
}

function parseTimeQuery(input?: string): ParsedTimeQuery | null {
  if (!input || !input.trim()) return null;
  const cleaned = input.trim().toLowerCase();

  // Matches "3:45 pm", "03:45", "15:45", "3.45", "3 baje", "3:45 baje"
  const match = cleaned.match(/\b(\d{1,2})(?:[:.](\d{1,2}))?\s*(am|pm|a\.m\.|p\.m\.|baje|subah|shaam|sham|raat|dopahar)?\b/);
  if (!match) return null;

  const rawHour = parseInt(match[1], 10);
  const minute = match[2] !== undefined ? parseInt(match[2], 10) : null;
  if (Number.isNaN(rawHour) || rawHour < 0 || rawHour > 23) return null;
  if (minute !== null && (Number.isNaN(minute) || minute < 0 || minute > 59)) return null;

  const suffix = (match[3] || '').replace(/\./g, '');
  let meridiem: 'AM' | 'PM' | null = null;
  if (suffix === 'am' || suffix === 'subah') meridiem = 'AM';
  else if (suffix === 'pm' || suffix === 'shaam' || suffix === 'sham' || suffix === 'raat' || suffix === 'dopahar') {
    meridiem = 'PM';
  }

  const candidates: number[] = [];
  const minVal = minute ?? 0;

  if (rawHour >= 13) {
    // Unambiguous 24h time
    candidates.push(rawHour * 60 + minVal);
    meridiem = 'PM';
  } else if (rawHour === 0) {
    candidates.push(minVal);
    meridiem = 'AM';
  } else if (meridiem === 'AM') {
    const h24 = rawHour === 12 ? 0 : rawHour;
    candidates.push(h24 * 60 + minVal);
  } else if (meridiem === 'PM') {
    const h24 = rawHour === 12 ? 12 : rawHour + 12;
    candidates.push(h24 * 60 + minVal);
  } else {
    // Ambiguous 1..12 without AM/PM — match both AM & PM
    const amH = rawHour === 12 ? 0 : rawHour;
    const pmH = rawHour === 12 ? 12 : rawHour + 12;
    candidates.push(amH * 60 + minVal, pmH * 60 + minVal);
  }

  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  const display =
    minute !== null
      ? `${hour12}:${String(minute).padStart(2, '0')}${meridiem ? ` ${meridiem}` : ''}`
      : `${hour12}:00${meridiem ? ` ${meridiem}` : ''}`;

  return { display, hour12, minute, meridiem, minutes24Candidates: candidates };
}

function entryMinutes24(entry: { time24?: string; timestamp: number }): number {
  if (entry.time24 && /^\d{2}:\d{2}$/.test(entry.time24)) {
    const [h, m] = entry.time24.split(':').map(Number);
    return h * 60 + m;
  }
  const d = new Date(entry.timestamp);
  return d.getHours() * 60 + d.getMinutes();
}

class JarvisMemoryVaultEngine {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private listeners = new Set<() => void>();
  private coreFactsCache: CoreFactEntry[] = [];
  private archiveCache: ConversationArchiveEntry[] = [];
  private hydrated = false;
  private hydratePromise: Promise<void> | null = null;
  private usingIdb = false;

  constructor() {
    this.loadFromLocalMirrorSync();
    if (typeof window !== 'undefined') {
      void this.ensureHydrated();
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitChange() {
    this.listeners.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  }

  private openDatabase(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);

        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_CORE_FACTS)) {
            const coreStore = db.createObjectStore(STORE_CORE_FACTS, { keyPath: 'id' });
            coreStore.createIndex('category', 'category', { unique: false });
            coreStore.createIndex('date', 'date', { unique: false });
            coreStore.createIndex('timestamp', 'timestamp', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CONVERSATION_ARCHIVE)) {
            const archiveStore = db.createObjectStore(STORE_CONVERSATION_ARCHIVE, { keyPath: 'id' });
            archiveStore.createIndex('date', 'date', { unique: false });
            archiveStore.createIndex('role', 'role', { unique: false });
            archiveStore.createIndex('timestamp', 'timestamp', { unique: false });
          }
        };

        req.onsuccess = () => {
          this.usingIdb = true;
          resolve(req.result);
        };

        req.onerror = () => {
          this.usingIdb = false;
          resolve(null);
        };
      } catch {
        this.usingIdb = false;
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  private loadFromLocalMirrorSync() {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(LOCAL_MIRROR_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.coreFacts)) {
        this.coreFactsCache = parsed.coreFacts;
      }
      if (Array.isArray(parsed?.conversationArchive)) {
        this.archiveCache = parsed.conversationArchive;
      }
    } catch {
      // Ignore corrupt mirror; IDB will restore on hydrate
    }
  }

  private persistLocalMirror() {
    if (typeof window === 'undefined') return;
    try {
      const payload = {
        version: 1,
        updatedAt: Date.now(),
        coreFacts: this.coreFactsCache,
        conversationArchive: this.archiveCache.slice(-MAX_LOCAL_MIRROR_ARCHIVE),
      };
      window.localStorage.setItem(LOCAL_MIRROR_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors on localStorage; IndexedDB holds unlimited archive
    }
  }

  private async readAllFromStore<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? (req.result as T[]) : []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  private async putToStore<T>(db: IDBDatabase, storeName: string, record: T): Promise<void> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async deleteFromStore(db: IDBDatabase, storeName: string, id: string): Promise<void> {
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async ensureHydrated(): Promise<void> {
    if (this.hydrated) return;
    if (this.hydratePromise) return this.hydratePromise;

    this.hydratePromise = (async () => {
      const db = await this.openDatabase();
      if (db) {
        const [idbFacts, idbArchive] = await Promise.all([
          this.readAllFromStore<CoreFactEntry>(db, STORE_CORE_FACTS),
          this.readAllFromStore<ConversationArchiveEntry>(db, STORE_CONVERSATION_ARCHIVE),
        ]);

        // Cross-sync mirror <-> IndexedDB so neither layer ever loses data
        const factMap = new Map<string, CoreFactEntry>();
        for (const f of this.coreFactsCache) factMap.set(f.id, f);
        for (const f of idbFacts) factMap.set(f.id, f);

        const archiveMap = new Map<string, ConversationArchiveEntry>();
        for (const a of this.archiveCache) archiveMap.set(a.id, a);
        for (const a of idbArchive) archiveMap.set(a.id, a);

        // If localStorage had items missing from IDB, backfill IDB
        const idbFactIds = new Set(idbFacts.map((f) => f.id));
        for (const f of factMap.values()) {
          if (!idbFactIds.has(f.id)) {
            await this.putToStore(db, STORE_CORE_FACTS, f);
          }
        }
        const idbArchiveIds = new Set(idbArchive.map((a) => a.id));
        for (const a of archiveMap.values()) {
          if (!idbArchiveIds.has(a.id)) {
            await this.putToStore(db, STORE_CONVERSATION_ARCHIVE, a);
          }
        }

        // Also migrate any legacy jarvis_memory_core facts once if present
        try {
          const legacyRaw = window.localStorage.getItem('jarvis_memory_core');
          if (legacyRaw) {
            const legacy = JSON.parse(legacyRaw);
            if (Array.isArray(legacy)) {
              for (const item of legacy) {
                if (item && typeof item.text === 'string' && item.text.trim()) {
                  const id = `legacy-${item.id || item.text.slice(0, 24)}`;
                  if (!factMap.has(id)) {
                    const parts = formatTimestampParts(Date.now());
                    const migrated: CoreFactEntry = {
                      id,
                      fact: item.text.trim(),
                      category: normalizeCategory(item.category),
                      ...parts,
                    };
                    factMap.set(id, migrated);
                    await this.putToStore(db, STORE_CORE_FACTS, migrated);
                  }
                }
              }
            }
          }
        } catch {}

        this.coreFactsCache = Array.from(factMap.values()).sort((a, b) => b.timestamp - a.timestamp);
        this.archiveCache = Array.from(archiveMap.values()).sort((a, b) => a.timestamp - b.timestamp);
        this.persistLocalMirror();
      }

      this.hydrated = true;
      this.emitChange();
    })();

    return this.hydratePromise;
  }

  public async saveCoreFact(
    fact: string,
    category?: string
  ): Promise<{ saved: CoreFactEntry; deduplicated: boolean }> {
    await this.ensureHydrated();
    const cleaned = fact.trim();
    const normCat = normalizeCategory(category);

    // Avoid exact duplicate facts
    const existing = this.coreFactsCache.find(
      (f) => f.fact.toLowerCase() === cleaned.toLowerCase()
    );
    if (existing) {
      return { saved: existing, deduplicated: true };
    }

    const parts = formatTimestampParts(Date.now());
    const entry: CoreFactEntry = {
      id: `fact-${parts.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
      fact: cleaned,
      category: normCat,
      ...parts,
    };

    this.coreFactsCache = [entry, ...this.coreFactsCache];
    const db = await this.openDatabase();
    if (db) {
      await this.putToStore(db, STORE_CORE_FACTS, entry);
    }
    this.persistLocalMirror();
    this.emitChange();

    return { saved: entry, deduplicated: false };
  }

  public async archiveMessage(
    role: 'user' | 'assistant',
    text: string,
    speaker?: string,
    customTimestamp?: number
  ): Promise<ConversationArchiveEntry | null> {
    await this.ensureHydrated();
    const cleaned = text.trim();
    if (!cleaned) return null;

    const ts = customTimestamp ?? Date.now();
    // Prevent accidental double-archiving of identical consecutive message within 4 seconds
    const last = this.archiveCache[this.archiveCache.length - 1];
    if (
      last &&
      last.role === role &&
      last.text === cleaned &&
      Math.abs(ts - last.timestamp) < 4000
    ) {
      return last;
    }

    const parts = formatTimestampParts(ts);
    const entry: ConversationArchiveEntry = {
      id: `conv-${parts.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
      role,
      speaker: speaker || (role === 'user' ? 'Ahad' : 'JARVIS'),
      text: cleaned,
      ...parts,
    };

    this.archiveCache = [...this.archiveCache, entry];
    const db = await this.openDatabase();
    if (db) {
      await this.putToStore(db, STORE_CONVERSATION_ARCHIVE, entry);
    }
    this.persistLocalMirror();
    this.emitChange();
    jarvisEvolutionEngine.observeConversationTurn(role, cleaned);

    return entry;
  }

  public async searchMemoryLogs(params: MemorySearchParams): Promise<MemorySearchResult> {
    await this.ensureHydrated();

    const rawKeyword = (params.keyword || '').trim().toLowerCase();
    const resolvedDate = parseRelativeOrAbsoluteDate(params.dateOrDaysAgo);
    const parsedTime = parseTimeQuery(params.exactTime);
    const limit = params.limit ?? 30;

    // Split keyword into meaningful tokens for flexible Hinglish matching
    const keywordTokens = rawKeyword
      ? rawKeyword
          .split(/\s+/)
          .filter((t) => t.length >= 2)
      : [];

    const matchesKeyword = (text: string): boolean => {
      if (keywordTokens.length === 0) return true;
      const hay = text.toLowerCase();
      if (hay.includes(rawKeyword)) return true;
      return keywordTokens.some((tok) => hay.includes(tok));
    };

    const matchesTime = (entry: { time24?: string; timestamp: number }, toleranceMin: number): boolean => {
      if (!parsedTime) return true;
      const mins = entryMinutes24(entry);
      return parsedTime.minutes24Candidates.some((cand) => {
        if (parsedTime.minute === null) {
          // Hour-only match (e.g. "3 baje" -> 3:00 to 3:59)
          return Math.floor(mins / 60) === Math.floor(cand / 60);
        }
        return Math.abs(mins - cand) <= toleranceMin;
      });
    };

    // 1. Search Core Facts
    const matchingCoreFacts = this.coreFactsCache.filter((f) => {
      if (resolvedDate && f.date !== resolvedDate) return false;
      if (parsedTime && !matchesTime(f, 15)) return false;
      return matchesKeyword(`${f.fact} ${f.category} ${f.date} ${f.day} ${f.time}`);
    });

    // 2. Search Conversation Archive (try exact minute / ±2 min first, then widen to ±15 min if needed)
    const filterArchive = (timeToleranceMin: number) =>
      this.archiveCache.filter((c) => {
        if (resolvedDate && c.date !== resolvedDate) return false;
        if (parsedTime && !matchesTime(c, timeToleranceMin)) return false;
        return matchesKeyword(`${c.text} ${c.speaker} ${c.date} ${c.day} ${c.time}`);
      });

    let matchingConversations = filterArchive(2);
    if (matchingConversations.length === 0 && parsedTime) {
      matchingConversations = filterArchive(15);
    }

    // Sort newest relevant hits or chronological within a specific day
    const sortedConversations = resolvedDate
      ? [...matchingConversations].sort((a, b) => a.timestamp - b.timestamp).slice(0, limit)
      : [...matchingConversations].sort((a, b) => b.timestamp - a.timestamp).slice(0, limit);

    const summaryParts: string[] = [];
    if (params.keyword) summaryParts.push(`keyword="${params.keyword}"`);
    if (resolvedDate) summaryParts.push(`date=${resolvedDate}`);
    if (parsedTime) summaryParts.push(`time≈${parsedTime.display}`);

    return {
      querySummary: summaryParts.join(', ') || 'all recent memories',
      resolvedDate,
      resolvedTime: parsedTime?.display || null,
      matchingCoreFacts: matchingCoreFacts.slice(0, limit),
      matchingConversations: sortedConversations,
      totalMatches: matchingCoreFacts.length + matchingConversations.length,
    };
  }

  public async deleteMemoryByKeyword(
    keyword: string
  ): Promise<{ deletedFacts: CoreFactEntry[]; deletedConversations: number }> {
    await this.ensureHydrated();
    const cleaned = keyword.trim().toLowerCase();
    if (!cleaned) {
      return { deletedFacts: [], deletedConversations: 0 };
    }

    const db = await this.openDatabase();
    const deletedFacts: CoreFactEntry[] = [];
    const remainingFacts: CoreFactEntry[] = [];

    for (const f of this.coreFactsCache) {
      if (f.fact.toLowerCase().includes(cleaned) || f.category.toLowerCase() === cleaned) {
        deletedFacts.push(f);
        if (db) await this.deleteFromStore(db, STORE_CORE_FACTS, f.id);
      } else {
        remainingFacts.push(f);
      }
    }

    let deletedConversations = 0;
    const remainingArchive: ConversationArchiveEntry[] = [];
    // Only delete conversation entries if no coreFact matched OR if keyword is very specific (>= 4 chars)
    const shouldPruneArchive = deletedFacts.length === 0 && cleaned.length >= 4;
    for (const c of this.archiveCache) {
      if (shouldPruneArchive && c.text.toLowerCase().includes(cleaned)) {
        deletedConversations++;
        if (db) await this.deleteFromStore(db, STORE_CONVERSATION_ARCHIVE, c.id);
      } else {
        remainingArchive.push(c);
      }
    }

    this.coreFactsCache = remainingFacts;
    this.archiveCache = remainingArchive;
    this.persistLocalMirror();
    this.emitChange();

    return { deletedFacts, deletedConversations };
  }

  public async deleteCoreFactById(id: string): Promise<void> {
    await this.ensureHydrated();
    this.coreFactsCache = this.coreFactsCache.filter((f) => f.id !== id);
    const db = await this.openDatabase();
    if (db) await this.deleteFromStore(db, STORE_CORE_FACTS, id);
    this.persistLocalMirror();
    this.emitChange();
  }

  public async deleteConversationById(id: string): Promise<void> {
    await this.ensureHydrated();
    this.archiveCache = this.archiveCache.filter((c) => c.id !== id);
    const db = await this.openDatabase();
    if (db) await this.deleteFromStore(db, STORE_CONVERSATION_ARCHIVE, id);
    this.persistLocalMirror();
    this.emitChange();
  }

  public async getAllCoreFacts(): Promise<CoreFactEntry[]> {
    await this.ensureHydrated();
    return [...this.coreFactsCache];
  }

  public async getAllConversations(): Promise<ConversationArchiveEntry[]> {
    await this.ensureHydrated();
    return [...this.archiveCache];
  }

  public getStatsSync(): MemoryVaultStats {
    const latestFactTs = this.coreFactsCache[0]?.timestamp ?? 0;
    const latestConvTs = this.archiveCache[this.archiveCache.length - 1]?.timestamp ?? 0;
    const lastUpdatedAt = Math.max(latestFactTs, latestConvTs) || null;
    return {
      coreFactsCount: this.coreFactsCache.length,
      conversationCount: this.archiveCache.length,
      storageMode: this.usingIdb ? 'IndexedDB + Mirror' : 'LocalStorage Mirror',
      lastUpdatedAt,
    };
  }

  /**
   * Builds a lightweight startup memory context injected directly into Gemini Live's systemInstruction:
   * (a) Real-time current date, day, and exact time
   * (b) Compact permanent coreFacts
   * (c) Latest 8 timestamped entries from conversationArchive (keeps active Live buffer lightweight while older logs stay safely in IndexedDB for searchMemoryLogs)
   */
  public async buildStartupMemoryContext(): Promise<string> {
    await this.ensureHydrated();
    const now = formatTimestampParts(Date.now());
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';

    const coreSection =
      this.coreFactsCache.length > 0
        ? this.coreFactsCache
            .slice(0, 25)
            .map(
              (f) =>
                `- [${f.category.toUpperCase()} | ${f.date} ${f.time}] ${f.fact.slice(0, 140)}`
            )
            .join('\n')
        : '- (No permanent core facts saved yet.)';

    const recent8 = this.archiveCache.slice(-8);
    const archiveSection =
      recent8.length > 0
        ? recent8
            .map(
              (c) =>
                `- [${c.date} | ${c.day} | ${c.time}] ${c.speaker}: ${c.text.slice(0, 200)}`
            )
            .join('\n')
        : '- (No prior archived conversations yet.)';

    const evolutionSection = jarvisEvolutionEngine.buildEvolutionContext();

    return [
      `CURRENT REAL-TIME DATE & TIME: ${now.day}, ${now.date} at ${now.time} (${tz})`,
      evolutionSection,
      `PERMANENT CORE MEMORY FACTS (Top ${Math.min(25, this.coreFactsCache.length)} of ${this.coreFactsCache.length} total — use searchMemoryLogs for older records):`,
      coreSection,
      `ACTIVE LIVE CONVERSATION BUFFER (Latest ${recent8.length} of ${this.archiveCache.length} archived in IndexedDB — use searchMemoryLogs for older chats):`,
      archiveSection,
    ].join('\n');
  }

  public async exportBackupJson(): Promise<string> {
    await this.ensureHydrated();
    const payload: MemoryVaultBackupPayload = {
      version: 2,
      dbName: 'JarvisMemoryDB',
      exportedAt: new Date().toISOString(),
      coreFacts: this.coreFactsCache,
      conversationArchive: this.archiveCache,
      evolutionProfile: jarvisEvolutionEngine.exportProfile(),
    };
    return JSON.stringify(payload, null, 2);
  }

  public async importBackupJson(
    rawJson: string
  ): Promise<{ importedFacts: number; importedConversations: number }> {
    await this.ensureHydrated();
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('Invalid JSON backup format.');
    }

    const incomingFacts: CoreFactEntry[] = Array.isArray(parsed.coreFacts)
      ? parsed.coreFacts
      : [];
    const incomingConvs: ConversationArchiveEntry[] = Array.isArray(parsed.conversationArchive)
      ? parsed.conversationArchive
      : [];

    const db = await this.openDatabase();
    let importedFacts = 0;
    let importedConversations = 0;

    const existingFactIds = new Set(this.coreFactsCache.map((f) => f.id));
    const existingFactTexts = new Set(this.coreFactsCache.map((f) => f.fact.toLowerCase()));

    for (const f of incomingFacts) {
      if (!f || typeof f.fact !== 'string' || !f.fact.trim()) continue;
      const ts = typeof f.timestamp === 'number' ? f.timestamp : Date.now();
      const parts = formatTimestampParts(ts);
      const id = typeof f.id === 'string' && f.id ? f.id : `fact-imp-${ts}-${Math.random().toString(36).slice(2, 6)}`;
      if (existingFactIds.has(id) || existingFactTexts.has(f.fact.trim().toLowerCase())) continue;

      const normalized: CoreFactEntry = {
        id,
        fact: f.fact.trim(),
        category: normalizeCategory(f.category),
        date: f.date || parts.date,
        day: f.day || parts.day,
        time: f.time || parts.time,
        time24: f.time24 || parts.time24,
        timestamp: ts,
      };
      this.coreFactsCache.push(normalized);
      existingFactIds.add(id);
      existingFactTexts.add(normalized.fact.toLowerCase());
      if (db) await this.putToStore(db, STORE_CORE_FACTS, normalized);
      importedFacts++;
    }

    const existingConvIds = new Set(this.archiveCache.map((c) => c.id));
    for (const c of incomingConvs) {
      if (!c || typeof c.text !== 'string' || !c.text.trim()) continue;
      const ts = typeof c.timestamp === 'number' ? c.timestamp : Date.now();
      const parts = formatTimestampParts(ts);
      const id = typeof c.id === 'string' && c.id ? c.id : `conv-imp-${ts}-${Math.random().toString(36).slice(2, 6)}`;
      if (existingConvIds.has(id)) continue;

      const role: 'user' | 'assistant' = c.role === 'assistant' ? 'assistant' : 'user';
      const normalized: ConversationArchiveEntry = {
        id,
        role,
        speaker: c.speaker || (role === 'user' ? 'Ahad' : 'JARVIS'),
        text: c.text.trim(),
        date: c.date || parts.date,
        day: c.day || parts.day,
        time: c.time || parts.time,
        time24: c.time24 || parts.time24,
        timestamp: ts,
      };
      this.archiveCache.push(normalized);
      existingConvIds.add(id);
      if (db) await this.putToStore(db, STORE_CONVERSATION_ARCHIVE, normalized);
      importedConversations++;
    }

    if (parsed.evolutionProfile && typeof parsed.evolutionProfile === 'object') {
      jarvisEvolutionEngine.importProfile(parsed.evolutionProfile);
    }

    this.coreFactsCache.sort((a, b) => b.timestamp - a.timestamp);
    this.archiveCache.sort((a, b) => a.timestamp - b.timestamp);
    this.persistLocalMirror();
    this.emitChange();

    return { importedFacts, importedConversations };
  }
}

export const jarvisMemoryVault = new JarvisMemoryVaultEngine();
