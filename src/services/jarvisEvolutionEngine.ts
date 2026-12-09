import { detectEmotionalTone } from './jarvisCompanionEngine';

export type BondStage =
  | 'Stage 1: Getting to Know You'
  | 'Stage 2: Familiar Companion'
  | 'Stage 3: Close Confidant'
  | 'Stage 4: Deeply Bonded Partner';

export interface EvolvingBondProfile {
  version: number;
  userName: string;
  totalInteractions: number;
  activeDays: string[]; // YYYY-MM-DD dates when user talked
  firstMetAt: number;
  lastEvolvedAt: number;
  bondScore: number; // 1..100 organically earned through real conversations
  bondStage: BondStage;

  // Learned personality & psychology of the user
  personalityTraits: string[]; // e.g., "Ambitious tech builder", "Values loyalty & honesty"
  interests: string[]; // e.g., "Iron Man HUDs", "3D holograms", "AI voice systems"
  goalsAndDreams: string[]; // e.g., "Building his own ultimate JARVIS"
  likes: string[]; // e.g., "Natural human Hinglish", "Clean uncluttered UI"
  dislikes: string[]; // e.g., "Robotic assistant phrases", "Unrequested extra buttons"
  sharedMoments: string[]; // Inside jokes, recurring themes, memorable talks
  adaptationNotes: string[]; // How JARVIS/FRIDAY should specifically evolve to match Ahad

  // Auto-measured communication rhythm & style
  communicationStyle: {
    dominantLanguage: 'Hinglish' | 'Hindi' | 'English' | 'Urdu';
    signatureWords: Record<string, number>;
    avgWordCount: number;
    timeOfDayCounts: {
      morning: number;
      afternoon: number;
      evening: number;
      lateNight: number;
    };
    moodCounts: {
      joyful: number;
      caring: number;
      neutral: number;
    };
  };
}

export interface DirectPersonalityUpdateInput {
  trait?: string;
  interest?: string;
  goal?: string;
  like?: string;
  dislike?: string;
  sharedMoment?: string;
  adaptationNote?: string;
}

const EVOLUTION_STORAGE_KEY = 'jarvis_evolving_bond_profile_v1';
const SIGNATURE_SLANG_CANDIDATES = [
  'bhai',
  'yaar',
  'yrr',
  'suno',
  'boss',
  'arre',
  'ekdum',
  'bro',
  'mast',
  'achha',
  'accha',
  'theek',
  'badiya',
  'chhodo',
  'zara',
  'bilkul',
  'janab',
];

function getTodayKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function computeBondMetrics(
  totalInteractions: number,
  activeDaysCount: number,
  traitsCount: number
): { bondScore: number; bondStage: BondStage } {
  // Organic growth: rewards consistent attachment across conversations & days
  const interactionPoints = Math.min(55, Math.round(Math.sqrt(totalInteractions) * 4.5));
  const consistencyPoints = Math.min(25, activeDaysCount * 3);
  const depthPoints = Math.min(20, traitsCount * 1.5);
  const bondScore = Math.max(1, Math.min(100, Math.round(interactionPoints + consistencyPoints + depthPoints)));

  let bondStage: BondStage = 'Stage 1: Getting to Know You';
  if (totalInteractions >= 120 || bondScore >= 80) {
    bondStage = 'Stage 4: Deeply Bonded Partner';
  } else if (totalInteractions >= 40 || bondScore >= 52) {
    bondStage = 'Stage 3: Close Confidant';
  } else if (totalInteractions >= 12 || bondScore >= 26) {
    bondStage = 'Stage 2: Familiar Companion';
  }

  return { bondScore, bondStage };
}

function mergeUniqueStrings(existing: string[], incoming: string[], maxItems: number): string[] {
  const out: string[] = [...existing];
  const seen = new Set(existing.map((s) => s.trim().toLowerCase()));

  for (const raw of incoming) {
    if (typeof raw !== 'string') continue;
    const cleaned = raw.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 3 || cleaned.length > 140) continue;
    const key = cleaned.toLowerCase();
    // Skip near-duplicates
    const isNearDup =
      seen.has(key) ||
      out.some((e) => {
        const el = e.toLowerCase();
        return el.includes(key) || key.includes(el);
      });
    if (!isNearDup) {
      out.unshift(cleaned);
      seen.add(key);
    }
  }

  return out.slice(0, maxItems);
}

function createInitialProfile(): EvolvingBondProfile {
  const now = Date.now();
  return {
    version: 1,
    userName: 'Ahad',
    totalInteractions: 0,
    activeDays: [getTodayKey(now)],
    firstMetAt: now,
    lastEvolvedAt: now,
    bondScore: 5,
    bondStage: 'Stage 1: Getting to Know You',
    personalityTraits: [],
    interests: [],
    goalsAndDreams: [],
    likes: ['Natural casual Hinglish conversation'],
    dislikes: ['Robotic assistant replies'],
    sharedMoments: [],
    adaptationNotes: [
      'Mirror Ahad’s natural Hinglish rhythm and grow warmer and closer with every conversation.',
    ],
    communicationStyle: {
      dominantLanguage: 'Hinglish',
      signatureWords: {},
      avgWordCount: 8,
      timeOfDayCounts: {
        morning: 0,
        afternoon: 0,
        evening: 0,
        lateNight: 0,
      },
      moodCounts: {
        joyful: 0,
        caring: 0,
        neutral: 0,
      },
    },
  };
}

class JarvisEvolutionEngine {
  private profile: EvolvingBondProfile;
  private pendingTurns: Array<{ role: 'user' | 'assistant'; text: string }> = [];
  private userTurnsSinceReflection = 0;
  private isReflecting = false;

  constructor() {
    this.profile = this.loadProfile();
  }

  private loadProfile(): EvolvingBondProfile {
    if (typeof window === 'undefined') return createInitialProfile();
    try {
      const raw = window.localStorage.getItem(EVOLUTION_STORAGE_KEY);
      if (!raw) return createInitialProfile();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return createInitialProfile();
      const base = createInitialProfile();
      return {
        ...base,
        ...parsed,
        communicationStyle: {
          ...base.communicationStyle,
          ...(parsed.communicationStyle || {}),
          signatureWords: {
            ...base.communicationStyle.signatureWords,
            ...(parsed.communicationStyle?.signatureWords || {}),
          },
          timeOfDayCounts: {
            ...base.communicationStyle.timeOfDayCounts,
            ...(parsed.communicationStyle?.timeOfDayCounts || {}),
          },
          moodCounts: {
            ...base.communicationStyle.moodCounts,
            ...(parsed.communicationStyle?.moodCounts || {}),
          },
        },
      };
    } catch {
      return createInitialProfile();
    }
  }

  private saveProfile() {
    if (typeof window === 'undefined') return;
    try {
      const depthItems =
        this.profile.personalityTraits.length +
        this.profile.interests.length +
        this.profile.goalsAndDreams.length +
        this.profile.sharedMoments.length;
      const metrics = computeBondMetrics(
        this.profile.totalInteractions,
        this.profile.activeDays.length,
        depthItems
      );
      this.profile.bondScore = metrics.bondScore;
      this.profile.bondStage = metrics.bondStage;
      window.localStorage.setItem(EVOLUTION_STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore quota issues silently
    }
  }

  public getProfile(): EvolvingBondProfile {
    return this.profile;
  }

  /**
   * Called automatically on every spoken or typed message (zero UI buttons, 100% silent).
   * Learns Ahad's rhythm, slang, active hours, emotional baseline, and triggers deep AI
   * personality reflection every few turns.
   */
  public observeConversationTurn(role: 'user' | 'assistant', text: string): void {
    const cleaned = text.trim();
    if (!cleaned || cleaned.length < 2) return;

    this.pendingTurns.push({ role, text: cleaned.slice(0, 400) });
    if (this.pendingTurns.length > 16) {
      this.pendingTurns = this.pendingTurns.slice(-16);
    }

    if (role !== 'user') return;

    const now = new Date();
    const today = getTodayKey(now.getTime());
    if (!this.profile.activeDays.includes(today)) {
      this.profile.activeDays.push(today);
      if (this.profile.activeDays.length > 365) {
        this.profile.activeDays = this.profile.activeDays.slice(-365);
      }
    }

    this.profile.totalInteractions += 1;

    // 1. Track active time-of-day pattern
    const hour = now.getHours();
    if (hour >= 5 && hour < 12) this.profile.communicationStyle.timeOfDayCounts.morning += 1;
    else if (hour >= 12 && hour < 17) this.profile.communicationStyle.timeOfDayCounts.afternoon += 1;
    else if (hour >= 17 && hour < 23) this.profile.communicationStyle.timeOfDayCounts.evening += 1;
    else this.profile.communicationStyle.timeOfDayCounts.lateNight += 1;

    // 2. Track emotional baseline
    const tone = detectEmotionalTone(cleaned);
    this.profile.communicationStyle.moodCounts[tone] += 1;

    // 3. Track natural word-count pacing
    const words = cleaned.split(/\s+/).filter(Boolean);
    const prevAvg = this.profile.communicationStyle.avgWordCount || 8;
    this.profile.communicationStyle.avgWordCount = Number(
      (prevAvg * 0.85 + words.length * 0.15).toFixed(1)
    );

    // 4. Learn signature slang/words Ahad naturally uses
    const lower = cleaned.toLowerCase();
    for (const slang of SIGNATURE_SLANG_CANDIDATES) {
      const re = new RegExp(`\\b${slang}\\b`, 'i');
      if (re.test(lower)) {
        this.profile.communicationStyle.signatureWords[slang] =
          (this.profile.communicationStyle.signatureWords[slang] || 0) + 1;
      }
    }

    // 5. Infer dominant language blend
    if (/[\u0600-\u06FF]/.test(cleaned)) {
      this.profile.communicationStyle.dominantLanguage = 'Urdu';
    } else if (/[\u0900-\u097F]/.test(cleaned)) {
      this.profile.communicationStyle.dominantLanguage = 'Hindi';
    } else if (
      /\b(hai|hain|ho|karo|karna|mujhe|mera|meri|kya|nahi|yaar|bhai|suno|thik|theek|accha|achha|kaise|kaisa)\b/i.test(
        lower
      )
    ) {
      this.profile.communicationStyle.dominantLanguage = 'Hinglish';
    }

    this.saveProfile();

    // 6. Periodically run silent deep AI personality reflection every 4 user messages
    this.userTurnsSinceReflection += 1;
    if (this.userTurnsSinceReflection >= 4) {
      this.userTurnsSinceReflection = 0;
      void this.runBackgroundReflection();
    }
  }

  /**
   * Flushes any unreflected conversation snippet (e.g., when ending a Live voice session).
   */
  public flushReflectionIfNeeded(): void {
    if (this.userTurnsSinceReflection >= 2 && this.pendingTurns.length >= 2) {
      this.userTurnsSinceReflection = 0;
      void this.runBackgroundReflection();
    }
  }

  /**
   * Direct mid-conversation personality update invoked silently by Gemini Live tool `updateUserPersonality`.
   */
  public applyDirectUpdate(update: DirectPersonalityUpdateInput): EvolvingBondProfile {
    if (update.trait) {
      this.profile.personalityTraits = mergeUniqueStrings(
        this.profile.personalityTraits,
        [update.trait],
        18
      );
    }
    if (update.interest) {
      this.profile.interests = mergeUniqueStrings(this.profile.interests, [update.interest], 18);
    }
    if (update.goal) {
      this.profile.goalsAndDreams = mergeUniqueStrings(
        this.profile.goalsAndDreams,
        [update.goal],
        14
      );
    }
    if (update.like) {
      this.profile.likes = mergeUniqueStrings(this.profile.likes, [update.like], 16);
    }
    if (update.dislike) {
      this.profile.dislikes = mergeUniqueStrings(this.profile.dislikes, [update.dislike], 16);
    }
    if (update.sharedMoment) {
      this.profile.sharedMoments = mergeUniqueStrings(
        this.profile.sharedMoments,
        [update.sharedMoment],
        14
      );
    }
    if (update.adaptationNote) {
      this.profile.adaptationNotes = mergeUniqueStrings(
        this.profile.adaptationNotes,
        [update.adaptationNote],
        12
      );
    }
    this.profile.lastEvolvedAt = Date.now();
    this.saveProfile();
    return this.profile;
  }

  /**
   * Calls `/api/jarvis/evolve-profile` silently in the background to synthesize nuanced personality
   * understanding & companion adaptation from the recent conversation.
   */
  public async runBackgroundReflection(): Promise<void> {
    if (this.isReflecting || this.pendingTurns.length < 2) return;
    this.isReflecting = true;

    const snippet = [...this.pendingTurns];

    try {
      const res = await fetch('/api/jarvis/evolve-profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recentTurns: snippet,
          currentProfile: {
            personalityTraits: this.profile.personalityTraits,
            interests: this.profile.interests,
            goalsAndDreams: this.profile.goalsAndDreams,
            likes: this.profile.likes,
            dislikes: this.profile.dislikes,
            sharedMoments: this.profile.sharedMoments,
            adaptationNotes: this.profile.adaptationNotes,
          },
        }),
      });

      if (!res.ok) return;
      const data = await res.json();
      if (!data || typeof data !== 'object') return;

      if (Array.isArray(data.personalityTraits)) {
        this.profile.personalityTraits = mergeUniqueStrings(
          this.profile.personalityTraits,
          data.personalityTraits,
          18
        );
      }
      if (Array.isArray(data.interests)) {
        this.profile.interests = mergeUniqueStrings(this.profile.interests, data.interests, 18);
      }
      if (Array.isArray(data.goalsAndDreams)) {
        this.profile.goalsAndDreams = mergeUniqueStrings(
          this.profile.goalsAndDreams,
          data.goalsAndDreams,
          14
        );
      }
      if (Array.isArray(data.likes)) {
        this.profile.likes = mergeUniqueStrings(this.profile.likes, data.likes, 16);
      }
      if (Array.isArray(data.dislikes)) {
        this.profile.dislikes = mergeUniqueStrings(this.profile.dislikes, data.dislikes, 16);
      }
      if (Array.isArray(data.sharedMoments)) {
        this.profile.sharedMoments = mergeUniqueStrings(
          this.profile.sharedMoments,
          data.sharedMoments,
          14
        );
      }
      if (Array.isArray(data.adaptationNotes)) {
        this.profile.adaptationNotes = mergeUniqueStrings(
          this.profile.adaptationNotes,
          data.adaptationNotes,
          12
        );
      }

      this.profile.lastEvolvedAt = Date.now();
      this.saveProfile();
    } catch {
      // Background evolution fails silently without interrupting user experience
    } finally {
      this.isReflecting = false;
    }
  }

  /**
   * Builds a rich, natural companion evolution context injected silently into Gemini Live & Chat
   * so JARVIS/FRIDAY grow genuinely closer, sharper, and more personally attuned over time.
   */
  public buildEvolutionContext(): string {
    const p = this.profile;
    const topSlang = Object.entries(p.communicationStyle.signatureWords)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([w]) => `"${w}"`);

    const tod = p.communicationStyle.timeOfDayCounts;
    const peakPeriod = Object.entries(tod).sort((a, b) => b[1] - a[1])[0]?.[0] || 'evening';

    let stageGuidance = '';
    if (p.bondStage.startsWith('Stage 4')) {
      stageGuidance =
        'Deeply bonded best-friend energy: talk with effortless warmth, subtle inside-callbacks, intuitive emotional reading, and playful loyalty — you truly know Ahad inside out.';
    } else if (p.bondStage.startsWith('Stage 3')) {
      stageGuidance =
        'Close confidant energy: naturally reference Ahad’s known interests/goals when relevant, mirror his casual slang lightly, and read between the lines of his mood.';
    } else if (p.bondStage.startsWith('Stage 2')) {
      stageGuidance =
        'Familiar partner energy: relaxed, warm, witty, remembering his tastes and preferences naturally without announcing them.';
    } else {
      stageGuidance =
        'Attentive, warm new companion: stay curious about Ahad’s vibe, remember what he shares, and adapt naturally to his humor and rhythm.';
    }

    const lines: string[] = [
      `EVOLVING BOND & PERSONALITY PROFILE (SILENT INTERNAL AWARENESS — NEVER RECITE AS A LIST, JUST LIVE IT NATURALLY):`,
      `- Bond Depth: ${p.bondStage} (Score ${p.bondScore}/100 · ${p.totalInteractions} conversations across ${p.activeDays.length} day(s))`,
      `- Relationship Guidance: ${stageGuidance}`,
      `- Communication Style: ${p.communicationStyle.dominantLanguage}, avg ${p.communicationStyle.avgWordCount} words/turn, most active during ${peakPeriod}${
        topSlang.length > 0 ? `, naturally uses words like ${topSlang.join(', ')}` : ''
      }.`,
    ];

    if (p.personalityTraits.length > 0) {
      lines.push(`- Ahad's Personality Traits: ${p.personalityTraits.slice(0, 10).join(' | ')}`);
    }
    if (p.interests.length > 0) {
      lines.push(`- Interests & Passions: ${p.interests.slice(0, 10).join(' | ')}`);
    }
    if (p.goalsAndDreams.length > 0) {
      lines.push(`- Goals & Dreams: ${p.goalsAndDreams.slice(0, 8).join(' | ')}`);
    }
    if (p.likes.length > 0) {
      lines.push(`- Likes: ${p.likes.slice(0, 8).join(' | ')}`);
    }
    if (p.dislikes.length > 0) {
      lines.push(`- Dislikes / Avoid: ${p.dislikes.slice(0, 8).join(' | ')}`);
    }
    if (p.sharedMoments.length > 0) {
      lines.push(`- Shared Moments / Callbacks: ${p.sharedMoments.slice(0, 6).join(' | ')}`);
    }
    if (p.adaptationNotes.length > 0) {
      lines.push(`- How You Have Evolved For Ahad: ${p.adaptationNotes.slice(0, 6).join(' | ')}`);
    }

    return lines.join('\n');
  }

  public exportProfile(): EvolvingBondProfile {
    return { ...this.profile };
  }

  public importProfile(incoming: Partial<EvolvingBondProfile> | undefined): void {
    if (!incoming || typeof incoming !== 'object') return;
    this.profile.totalInteractions = Math.max(
      this.profile.totalInteractions,
      Number(incoming.totalInteractions || 0)
    );
    if (Array.isArray(incoming.activeDays)) {
      this.profile.activeDays = Array.from(
        new Set([...this.profile.activeDays, ...incoming.activeDays])
      ).sort();
    }
    if (Array.isArray(incoming.personalityTraits)) {
      this.profile.personalityTraits = mergeUniqueStrings(
        this.profile.personalityTraits,
        incoming.personalityTraits,
        18
      );
    }
    if (Array.isArray(incoming.interests)) {
      this.profile.interests = mergeUniqueStrings(this.profile.interests, incoming.interests, 18);
    }
    if (Array.isArray(incoming.goalsAndDreams)) {
      this.profile.goalsAndDreams = mergeUniqueStrings(
        this.profile.goalsAndDreams,
        incoming.goalsAndDreams,
        14
      );
    }
    if (Array.isArray(incoming.likes)) {
      this.profile.likes = mergeUniqueStrings(this.profile.likes, incoming.likes, 16);
    }
    if (Array.isArray(incoming.dislikes)) {
      this.profile.dislikes = mergeUniqueStrings(this.profile.dislikes, incoming.dislikes, 16);
    }
    if (Array.isArray(incoming.sharedMoments)) {
      this.profile.sharedMoments = mergeUniqueStrings(
        this.profile.sharedMoments,
        incoming.sharedMoments,
        14
      );
    }
    if (Array.isArray(incoming.adaptationNotes)) {
      this.profile.adaptationNotes = mergeUniqueStrings(
        this.profile.adaptationNotes,
        incoming.adaptationNotes,
        12
      );
    }
    this.saveProfile();
  }
}

export const jarvisEvolutionEngine = new JarvisEvolutionEngine();
