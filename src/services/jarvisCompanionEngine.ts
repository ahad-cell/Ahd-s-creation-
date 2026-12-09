import { LivePersona } from './jarvisLiveClient';

export type EmotionalTone = 'neutral' | 'caring' | 'joyful';

export type ProactiveReason = 'long_absence' | 'late_night' | 'idle_silence' | 'normal';

export interface ProactiveCheckIn {
  reason: ProactiveReason;
  hoursAway: number;
  emotion: EmotionalTone;
  spokenLine: string;
  liveDirectivePrompt: string;
}

export const LAST_SEEN_STORAGE_KEY = 'jarvis_last_seen';
const FIVE_HOURS_MS = 5 * 60 * 60 * 1000;

// Capture the previous last-seen timestamp ONCE when the page loads, before heartbeat updates it
let initialPreviousLastSeenMs: number | null = null;
let didSnapshotInitialLastSeen = false;

export function getInitialLastSeenSnapshot(): number | null {
  if (typeof window === 'undefined') return null;
  if (!didSnapshotInitialLastSeen) {
    didSnapshotInitialLastSeen = true;
    try {
      const raw = window.localStorage.getItem(LAST_SEEN_STORAGE_KEY);
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed > 0) {
          initialPreviousLastSeenMs = parsed;
        }
      }
    } catch {
      initialPreviousLastSeenMs = null;
    }
  }
  return initialPreviousLastSeenMs;
}

export function touchJarvisLastSeen(customTs: number = Date.now()): void {
  if (typeof window === 'undefined') return;
  // Always snapshot prior value before first write
  getInitialLastSeenSnapshot();
  try {
    window.localStorage.setItem(LAST_SEEN_STORAGE_KEY, String(customTs));
  } catch {
    // ignore storage quota
  }
}

export function isLateNightWindow(now: Date = new Date()): boolean {
  const hour = now.getHours();
  const min = now.getMinutes();
  // 11:30 PM (23:30) through 4:00 AM (04:00)
  return (hour === 23 && min >= 30) || hour < 4;
}

export function isDifferentCalendarDay(prevMs: number, now: Date = new Date()): boolean {
  const prev = new Date(prevMs);
  return (
    prev.getFullYear() !== now.getFullYear() ||
    prev.getMonth() !== now.getMonth() ||
    prev.getDate() !== now.getDate()
  );
}

export function buildLongAbsenceCheckIn(
  persona: LivePersona = 'jarvis',
  hoursAway = 7
): ProactiveCheckIn {
  const isFriday = persona === 'friday';
  const spokenLine = isFriday
    ? 'Boss, aap kaha the subah se? Aap mujhe dikh hi nahi rahe the, sab theek toh hai na?'
    : 'Sir, aap kaha ho subah se? Aap mujhe dikh nahi rahe the, sab theek toh hai?';

  const liveDirectivePrompt = isFriday
    ? `[PROACTIVE CHECK-IN — SPEAK FIRST IMMEDIATELY] Boss lagbhag ${Math.max(
        5,
        Math.round(hoursAway)
      )} ghante baad wapas aaye hain. Bilkul caring, warm real human companion ki tarah feminine Hinglish mein seedha yahi line bolo (kuch aur mat jodo): "${spokenLine}"`
    : `[PROACTIVE CHECK-IN — SPEAK FIRST IMMEDIATELY] Sir lagbhag ${Math.max(
        5,
        Math.round(hoursAway)
      )} ghante baad wapas aaye hain. Bilkul caring, warm real human companion ki tarah masculine Hinglish mein seedha yahi line bolo (kuch aur mat jodo): "${spokenLine}"`;

  return {
    reason: 'long_absence',
    hoursAway,
    emotion: 'caring',
    spokenLine,
    liveDirectivePrompt,
  };
}

export function buildLateNightCheckIn(persona: LivePersona = 'jarvis'): ProactiveCheckIn {
  const isFriday = persona === 'friday';
  const spokenLine = isFriday
    ? 'Boss, itni raat ho gayi hai, abhi tak jaag rahe ho? Thoda aaram bhi kar lo na.'
    : 'Boss, itni raat ho gayi hai, abhi tak jaag rahe ho? Thoda aaram bhi kar lo.';

  const liveDirectivePrompt = isFriday
    ? `[PROACTIVE LATE-NIGHT CHECK-IN — SPEAK FIRST IMMEDIATELY] Abhi bohot raat ho rahi hai. Soft, caring feminine Hinglish voice mein seedha yahi line bolo: "${spokenLine}"`
    : `[PROACTIVE LATE-NIGHT CHECK-IN — SPEAK FIRST IMMEDIATELY] Abhi bohot raat ho rahi hai. Soft, caring masculine Hinglish voice mein seedha yahi line bolo: "${spokenLine}"`;

  return {
    reason: 'late_night',
    hoursAway: 0,
    emotion: 'caring',
    spokenLine,
    liveDirectivePrompt,
  };
}

export function buildIdleSilenceCheckIn(persona: LivePersona = 'jarvis'): ProactiveCheckIn {
  const isFriday = persona === 'friday';
  const spokenLine = 'Bada sannata hai boss... kisi gehri soch me ho kya?';

  const liveDirectivePrompt = isFriday
    ? `[PROACTIVE IDLE CHECK-IN] Boss pichle 3 minute se bilkul chup hain. Soft, friendly, caring feminine Hinglish voice mein bas yahi ek chhoti line bolkar sannata todo: "${spokenLine}"`
    : `[PROACTIVE IDLE CHECK-IN] Boss pichle 3 minute se bilkul chup hain. Soft, friendly, caring masculine Hinglish voice mein bas yahi ek chhoti line bolkar sannata todo: "${spokenLine}"`;

  return {
    reason: 'idle_silence',
    hoursAway: 0,
    emotion: 'caring',
    spokenLine,
    liveDirectivePrompt,
  };
}

/**
 * Evaluates whether JARVIS/FRIDAY should proactively speak first upon opening/connecting
 * based on `jarvis_last_seen` (>5 hours or since morning/yesterday) or late-night hours (11:30 PM - 4:00 AM).
 */
export function evaluateStartupProactiveCheckIn(
  persona: LivePersona = 'jarvis',
  now: Date = new Date()
): ProactiveCheckIn {
  const prevMs = getInitialLastSeenSnapshot();
  const nowMs = now.getTime();
  const diffMs = prevMs ? Math.max(0, nowMs - prevMs) : 0;
  const hoursAway = diffMs / (60 * 60 * 1000);

  // 1. Long absence: > 5 hours away, OR absent since previous day / morning (when it's now afternoon/evening)
  const awaySinceMorning =
    prevMs !== null &&
    diffMs >= 4 * 60 * 60 * 1000 &&
    new Date(prevMs).getHours() < 12 &&
    now.getHours() >= 15;

  if (
    prevMs !== null &&
    (diffMs >= FIVE_HOURS_MS || isDifferentCalendarDay(prevMs, now) || awaySinceMorning)
  ) {
    return buildLongAbsenceCheckIn(persona, Math.max(5, hoursAway));
  }

  // 2. Late night check-in (11:30 PM - 4:00 AM)
  if (isLateNightWindow(now)) {
    return buildLateNightCheckIn(persona);
  }

  // 3. Normal warm human companion greeting (zero robotic "How can I assist you?")
  const isFriday = persona === 'friday';
  const spokenLine = isFriday
    ? 'Haan boss, aa gayi! Bolo kya chal raha hai?'
    : 'Haan boss, aa gaya! Bolo kya scene hai?';

  const liveDirectivePrompt = isFriday
    ? `[COMPANION WAKE-UP] Boss ne abhi live connect kiya hai. Bilkul natural, warm dost ki tarah 1 chhoti Hinglish line (max 8 words) bolo, jaise: "${spokenLine}". KABHI mat bolna "Main ek AI hu" ya "How can I assist you".`
    : `[COMPANION WAKE-UP] Boss ne abhi live connect kiya hai. Bilkul natural, warm dost ki tarah 1 chhoti Hinglish line (max 8 words) bolo, jaise: "${spokenLine}". KABHI mat bolna "Main ek AI hu" ya "How can I assist you".`;

  return {
    reason: 'normal',
    hoursAway,
    emotion: 'neutral',
    spokenLine,
    liveDirectivePrompt,
  };
}

/**
 * Simulates a 7-hour absence in localStorage & memory snapshot for testing the proactive dialogue anytime.
 */
export function simulateLongAbsence(persona: LivePersona = 'jarvis'): ProactiveCheckIn {
  const sevenHoursAgo = Date.now() - 7 * 60 * 60 * 1000;
  initialPreviousLastSeenMs = sevenHoursAgo;
  didSnapshotInitialLastSeen = true;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LAST_SEEN_STORAGE_KEY, String(sevenHoursAgo));
    } catch {}
  }
  return buildLongAbsenceCheckIn(persona, 7);
}

/**
 * Real-time lightweight Hinglish + English emotional tone detector for syncing 3D hologram glow pulses.
 */
export function detectEmotionalTone(text: string): EmotionalTone {
  const lower = (text || '').toLowerCase();
  if (!lower.trim()) return 'neutral';

  // Sad / Stressed / Tired / Low energy / Caring check-in
  const caringRegex =
    /\b(sad|upset|depressed|lonely|tired|exhausted|stressed|stress|tension|pareshan|udaas|udas|dukhi|thak|thaka|thakan|neend|bored|akela|hurt|crying|rona|bura lag|low lag|maza nahi|mood off|sick|bimar|tabiyat|headache|sar dard|sannata|kya hua|sab theek|aaram kar|itni raat|subah se|dikh nahi|fikaar|fikar|care)\b/i;
  if (caringRegex.test(lower)) {
    return 'caring';
  }

  // Happy / Joking / Laughing / Excited / Playful
  const joyfulRegex =
    /\b(haha|hehe|lol|lmao|rofl|mast|awesome|amazing|badiya|badhiya|zabardast|shandar|wah|arre wah|khush|happy|excited|joke|mazak|funny|hasna|hasi|party|congrats|mubarak|jeeta|win|victory|kamaal|kamal|superb|love it|ekdum mast|bohot acha|bahut achha)\b/i;
  if (joyfulRegex.test(lower) || /[😂🤣😄😁🎉🔥]/.test(text)) {
    return 'joyful';
  }

  return 'neutral';
}
