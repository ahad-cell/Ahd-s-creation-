import {
  evaluateStartupProactiveCheckIn,
  ProactiveReason,
} from './jarvisCompanionEngine';
import { LivePersona } from './jarvisLiveClient';

export type DayPeriod = 'morning' | 'afternoon' | 'evening';

export interface JarvisGreetingPayload {
  period: DayPeriod;
  greeting: 'Good morning' | 'Good afternoon' | 'Good evening';
  headline: string;
  subtitle: string;
  spokenMessage: string;
  consoleMessage: string;
  proactiveReason: ProactiveReason;
}

/**
 * Builds a warm, natural human-companion startup greeting (zero robotic assistant lines).
 * Automatically adapts for >5h absence or late-night hours (11:30 PM - 4:00 AM).
 */
export function getJarvisTimeGreeting(
  userName = 'Boss',
  now: Date = new Date(),
  persona: LivePersona = 'jarvis'
): JarvisGreetingPayload {
  const hour = now.getHours();

  let period: DayPeriod;
  let greeting: JarvisGreetingPayload['greeting'];

  if (hour >= 5 && hour < 12) {
    period = 'morning';
    greeting = 'Good morning';
  } else if (hour >= 12 && hour < 17) {
    period = 'afternoon';
    greeting = 'Good afternoon';
  } else {
    period = 'evening';
    greeting = 'Good evening';
  }

  const proactive = evaluateStartupProactiveCheckIn(persona, now);

  let headline = `${greeting}, ${userName}`;
  let subtitle = 'All systems synced and right here with you.';
  let spokenMessage = proactive.spokenLine;
  let consoleMessage = proactive.spokenLine;

  if (proactive.reason === 'long_absence') {
    headline = `Welcome back, ${userName}`;
    subtitle = 'Missed you around here — glad you are back.';
  } else if (proactive.reason === 'late_night') {
    headline = `Late night, ${userName}`;
    subtitle = 'Quiet hours active — taking it easy with you.';
  } else {
    spokenMessage =
      persona === 'friday'
        ? `${greeting} boss! Main yahin hoon, bolo kya chal raha hai?`
        : `${greeting} boss! Ekdum ready hoon, bolo kya scene hai?`;
    consoleMessage = spokenMessage;
  }

  return {
    period,
    greeting,
    headline,
    subtitle,
    spokenMessage,
    consoleMessage,
    proactiveReason: proactive.reason,
  };
}

/**
 * Triggers the companion startup check-in when the page loads.
 * Speaks proactively on long absence or late night (with a one-time gesture fallback if browser blocks autoplay).
 */
export function triggerJarvisStartupGreeting(options: {
  userName?: string;
  persona?: LivePersona;
  speakEnabled?: boolean;
  onDisplay: (payload: JarvisGreetingPayload) => void;
  onSpeak?: (text: string) => void;
}): () => void {
  const payload = getJarvisTimeGreeting(
    options.userName || 'Boss',
    new Date(),
    options.persona || 'jarvis'
  );
  options.onDisplay(payload);

  if (!options.speakEnabled || !options.onSpeak || typeof window === 'undefined') {
    return () => {};
  }

  let spoken = false;
  const speakOnce = () => {
    if (spoken) return;
    spoken = true;
    options.onSpeak?.(payload.spokenMessage);
    window.removeEventListener('pointerdown', speakOnce);
    window.removeEventListener('keydown', speakOnce);
  };

  try {
    const hasActivation =
      (navigator as unknown as { userActivation?: { hasBeenActive?: boolean } }).userActivation
        ?.hasBeenActive ?? false;

    if (hasActivation) {
      speakOnce();
    } else {
      window.addEventListener('pointerdown', speakOnce, { once: true, passive: true });
      window.addEventListener('keydown', speakOnce, { once: true, passive: true });
    }
  } catch {
    // Ignore autoplay restrictions gracefully
  }

  return () => {
    spoken = true;
    window.removeEventListener('pointerdown', speakOnce);
    window.removeEventListener('keydown', speakOnce);
  };
}
