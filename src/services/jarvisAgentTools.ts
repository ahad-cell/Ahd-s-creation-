import { ThemeColor } from '../types/jarvis';

export type HudMode = 'normal' | 'red_alert' | 'sleep' | 'gold' | 'lightning_gold' | 'emerald';

export type SystemNavTarget =
  | 'console'
  | 'daily_life'
  | 'protocols'
  | 'intel'
  | 'memory'
  | 'vision'
  | 'apps'
  | 'live'
  | 'main_suit'
  | 'switch_friday'
  | 'switch_jarvis'
  | 'air_gesture_on'
  | 'air_gesture_off'
  | 'sound_on'
  | 'sound_off'
  | 'voice_on'
  | 'voice_off'
  | 'diagnostics'
  | 'self_heal'
  | 'reset_session';

export type SupportedAppName =
  | 'youtube'
  | 'whatsapp'
  | 'instagram'
  | 'free_fire'
  | 'calendar'
  | 'contacts'
  | 'google';

export interface AppLaunchDescriptor {
  key: SupportedAppName;
  displayName: string;
  primaryUrl: string;
  fallbackUrl?: string;
  fallbackLabel?: string;
  isNativeScheme: boolean;
}

export interface HudModeTheme {
  label: string;
  accentHex: string;
  secondaryHex: string;
  ring1Hex: number;
  ring2Hex: number;
  primaryHexNum: number;
  secondaryHexNum: number;
  dimFactor: number;
  bannerText?: string;
}

export const HUD_MODE_THEMES: Record<HudMode, HudModeTheme> = {
  normal: {
    label: 'NORMAL · CYAN',
    accentHex: '#00f0ff',
    secondaryHex: '#38bdf8',
    primaryHexNum: 0x00f0ff,
    secondaryHexNum: 0x38bdf8,
    ring1Hex: 0x00f0ff,
    ring2Hex: 0x0077ff,
    dimFactor: 1.0,
  },
  red_alert: {
    label: 'RED ALERT',
    accentHex: '#ff0033',
    secondaryHex: '#ff4d6d',
    primaryHexNum: 0xff0033,
    secondaryHexNum: 0xff4d6d,
    ring1Hex: 0xff0033,
    ring2Hex: 0x990022,
    dimFactor: 1.15,
    bannerText: 'WARNING · RED ALERT PROTOCOL ENGAGED',
  },
  emerald: {
    label: 'STEALTH EMERALD',
    accentHex: '#10b981',
    secondaryHex: '#6ee7b7',
    primaryHexNum: 0x10b981,
    secondaryHexNum: 0x6ee7b7,
    ring1Hex: 0x10b981,
    ring2Hex: 0x059669,
    dimFactor: 1.05,
    bannerText: 'STEALTH EMERALD MATRIX · OPTIMAL STATUS',
  },
  gold: {
    label: 'GOLD MARK MODE',
    accentHex: '#ffbb00',
    secondaryHex: '#ffe066',
    primaryHexNum: 0xffbb00,
    secondaryHexNum: 0xffe066,
    ring1Hex: 0xffbb00,
    ring2Hex: 0xb37700,
    dimFactor: 1.08,
    bannerText: 'STARK MARK GOLD ARMOR INTERFACE ACTIVE',
  },
  lightning_gold: {
    label: '⚡ LIGHTNING GOLD',
    accentHex: '#ffea00',
    secondaryHex: '#fff8b0',
    primaryHexNum: 0xffea00,
    secondaryHexNum: 0xfff8b0,
    ring1Hex: 0xffea00,
    ring2Hex: 0xffaa00,
    dimFactor: 1.24,
    bannerText: '⚡ LIGHTNING GOLD OVERDRIVE · MAXIMUM RADIANCE ⚡',
  },
  sleep: {
    label: 'SLEEP STANDBY',
    accentHex: '#00f0ff',
    secondaryHex: '#1e4e68',
    primaryHexNum: 0x00b4d8,
    secondaryHexNum: 0x1e4e68,
    ring1Hex: 0x005f73,
    ring2Hex: 0x003344,
    dimFactor: 0.25,
    bannerText: 'LOW POWER SLEEP · SAY "HELLO JARVIS" TO WAKE',
  },
};

export function themeToHudMode(theme: ThemeColor): HudMode {
  switch (theme) {
    case 'crimson':
      return 'red_alert';
    case 'emerald':
      return 'emerald';
    case 'amber':
      return 'gold';
    case 'lightning_gold':
      return 'lightning_gold';
    case 'cyan':
    default:
      return 'normal';
  }
}

export function hudModeToTheme(mode: HudMode): ThemeColor {
  switch (mode) {
    case 'red_alert':
      return 'crimson';
    case 'emerald':
      return 'emerald';
    case 'gold':
      return 'amber';
    case 'lightning_gold':
      return 'lightning_gold';
    case 'normal':
    case 'sleep':
    default:
      return 'cyan';
  }
}

export const SYSTEM_NAV_LABELS: Record<SystemNavTarget, string> = {
  console: 'CONSOLE TERMINAL',
  daily_life: 'DAINIK SAHAYAK',
  protocols: 'STARK PROTOCOLS',
  intel: 'INTEL LOG',
  memory: 'MEMORY CORE',
  vision: 'VISION SCANNER',
  apps: 'CONNECTED APPS',
  live: 'JARVIS LIVE 3D VOICE',
  main_suit: 'MAIN STARK SUIT',
  switch_friday: 'FEMALE FRIDAY VOICE',
  switch_jarvis: 'MALE JARVIS VOICE',
  air_gesture_on: 'AIR GESTURE MOUSE ON',
  air_gesture_off: 'AIR GESTURE MOUSE OFF',
  sound_on: 'HUD SOUND FX ON',
  sound_off: 'HUD SOUND FX MUTED',
  voice_on: 'VOICE OUTPUT ON',
  voice_off: 'VOICE OUTPUT MUTED',
  diagnostics: 'SYSTEM DIAGNOSTICS',
  self_heal: 'AUTONOMOUS SELF-HEAL & SYSTEM UPDATE',
  reset_session: 'RESET SESSION',
};

export const APP_DEEP_LINK_MAP: Record<SupportedAppName, AppLaunchDescriptor> = {
  youtube: {
    key: 'youtube',
    displayName: 'YOUTUBE',
    primaryUrl: 'https://m.youtube.com',
    isNativeScheme: false,
  },
  whatsapp: {
    key: 'whatsapp',
    displayName: 'WHATSAPP',
    primaryUrl: 'whatsapp://send',
    fallbackUrl: 'https://wa.me/',
    fallbackLabel: 'Open WhatsApp Web',
    isNativeScheme: true,
  },
  instagram: {
    key: 'instagram',
    displayName: 'INSTAGRAM',
    primaryUrl: 'https://instagram.com',
    isNativeScheme: false,
  },
  free_fire: {
    key: 'free_fire',
    displayName: 'FREE FIRE MAX',
    primaryUrl: 'intent:#Intent;package=com.dts.freefiremax;end',
    fallbackUrl: 'intent:#Intent;package=com.dts.freefireth;end',
    fallbackLabel: 'Try Free Fire Standard',
    isNativeScheme: true,
  },
  calendar: {
    key: 'calendar',
    displayName: 'CALENDAR',
    primaryUrl: 'content://com.android.calendar/time/',
    fallbackUrl: 'https://calendar.google.com',
    fallbackLabel: 'Open Google Calendar',
    isNativeScheme: true,
  },
  contacts: {
    key: 'contacts',
    displayName: 'CONTACTS / DIALER',
    primaryUrl: 'tel:',
    isNativeScheme: true,
  },
  google: {
    key: 'google',
    displayName: 'GOOGLE',
    primaryUrl: 'https://www.google.com',
    isNativeScheme: false,
  },
};

export function normalizeAppName(raw: string): SupportedAppName | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned in APP_DEEP_LINK_MAP) {
    return cleaned as SupportedAppName;
  }
  if (cleaned.includes('youtube') || cleaned.includes('yt')) return 'youtube';
  if (cleaned.includes('whatsapp') || cleaned.includes('wa')) return 'whatsapp';
  if (cleaned.includes('insta')) return 'instagram';
  if (cleaned.includes('free') && cleaned.includes('fire')) return 'free_fire';
  if (cleaned.includes('calendar') || cleaned.includes('calender')) return 'calendar';
  if (cleaned.includes('contact') || cleaned.includes('dial') || cleaned.includes('phone') || cleaned.includes('call')) {
    return 'contacts';
  }
  if (cleaned.includes('google') || cleaned.includes('search')) return 'google';
  return null;
}

export function normalizeHudMode(raw: string): HudMode | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned === 'normal' || cleaned === 'cyan' || cleaned === 'default' || cleaned === 'blue') return 'normal';
  if (cleaned === 'red_alert' || cleaned === 'red' || cleaned === 'alert' || cleaned === 'crimson') return 'red_alert';
  if (cleaned === 'emerald' || cleaned === 'green' || cleaned === 'stealth') return 'emerald';
  if (
    cleaned === 'lightning_gold' ||
    cleaned === 'lighting_gold' ||
    cleaned === 'bright_gold' ||
    cleaned === 'electric_gold' ||
    cleaned === 'super_gold'
  ) {
    return 'lightning_gold';
  }
  if (cleaned === 'gold' || cleaned === 'golden' || cleaned === 'amber') return 'gold';
  if (cleaned === 'sleep' || cleaned === 'standby' || cleaned === 'sleep_mode') return 'sleep';
  return null;
}

export function normalizeThemeColor(raw: string): ThemeColor | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned === 'cyan' || cleaned === 'normal' || cleaned === 'blue' || cleaned === 'default') return 'cyan';
  if (cleaned === 'crimson' || cleaned === 'red' || cleaned === 'red_alert') return 'crimson';
  if (cleaned === 'emerald' || cleaned === 'green') return 'emerald';
  if (
    cleaned === 'lightning_gold' ||
    cleaned === 'lighting_gold' ||
    cleaned === 'bright_gold' ||
    cleaned === 'electric_gold'
  ) {
    return 'lightning_gold';
  }
  if (cleaned === 'amber' || cleaned === 'gold' || cleaned === 'golden') return 'amber';
  return null;
}

export function normalizeSystemNavTarget(raw: string): SystemNavTarget | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned in SYSTEM_NAV_LABELS) {
    return cleaned as SystemNavTarget;
  }
  if (cleaned.includes('connected') || cleaned === 'app' || cleaned === 'apps_hub') return 'apps';
  if (cleaned.includes('protocol')) return 'protocols';
  if (cleaned.includes('memory')) return 'memory';
  if (cleaned.includes('vision') || cleaned.includes('camera') || cleaned.includes('scan')) return 'vision';
  if (cleaned.includes('intel') || cleaned.includes('note')) return 'intel';
  if (cleaned.includes('daily') || cleaned.includes('dainik') || cleaned.includes('sahayak')) return 'daily_life';
  if (cleaned.includes('console') || cleaned.includes('terminal') || cleaned.includes('chat')) return 'console';
  if (cleaned.includes('live')) return 'live';
  if (cleaned.includes('main') || cleaned.includes('suite') || cleaned.includes('dashboard')) return 'main_suit';
  if (cleaned.includes('air') && (cleaned.includes('off') || cleaned.includes('band') || cleaned.includes('stop'))) {
    return 'air_gesture_off';
  }
  if (cleaned.includes('air') || cleaned.includes('gesture')) return 'air_gesture_on';
  if (cleaned.includes('friday') || cleaned.includes('female')) return 'switch_friday';
  if (cleaned === 'jarvis' || cleaned.includes('switch_jarvis') || cleaned.includes('male_jarvis') || cleaned.includes('male_voice')) {
    return 'switch_jarvis';
  }
  if (
    cleaned.includes('self_heal') ||
    cleaned.includes('heal') ||
    cleaned.includes('repair') ||
    cleaned.includes('update') ||
    cleaned.includes('fix')
  ) {
    return 'self_heal';
  }
  if (cleaned.includes('diagnostic')) return 'diagnostics';
  return null;
}

/**
 * Detects Hinglish/Hindi/English commands asking JARVIS/FRIDAY to update the system,
 * self-heal, repair bugs, or solve system issues autonomously.
 */
export function detectSelfHealCommandPhrase(input: string): boolean {
  const text = input.toLowerCase().trim();
  if (!text) return false;

  if (
    /\b(self[\s-]*heal|auto[\s-]*heal|auto[\s-]*repair|system[\s-]*update|update[\s-]*system|system[\s-]*repair|repair[\s-]*system|system[\s-]*fix|fix[\s-]*system|system[\s-]*upgrade|upgrade[\s-]*system|firmware[\s-]*update|bug[\s-]*fix|issue[\s-]*solve|problem[\s-]*solve|solve[\s-]*issue|khud[\s-]*se[\s-]*update|apne[\s-]*aap[\s-]*update)\b/i.test(
      text
    )
  ) {
    return true;
  }

  const hasSystemOrIssueWord =
    /\b(system|jarvis|friday|firmware|software|issue|problem|error|bug|glitch|fault|kharabi|dikkat|galti)\b/i.test(
      text
    ) || /(सिस्टम|अपडेट|रिपेयर|ठीक|सॉल्व|दिक्कत|प्रॉब्लम)/i.test(text);

  const hasHealOrUpdateVerb =
    /\b(update|upgrade|heal|repair|fix|solve|theek|thik|sudhar|patch|recover|refresh|restore)\b/i.test(
      text
    ) || /(अपडेट|रिपेयर|ठीक\s*करो|सॉल्व\s*करो|सुधारो)/i.test(text);

  return hasSystemOrIssueWord && hasHealOrUpdateVerb;
}

/**
 * Detects explicit Hinglish/Hindi/English commands to switch between Female FRIDAY and Male JARVIS.
 * Used in both Live Voice mode (as instant backup to tool calling) and Main Suit.
 */
export function detectLivePersonaSwitchPhrase(
  input: string
): { persona: 'friday' | 'jarvis'; voiceName?: string } | null {
  const text = input.toLowerCase().trim();
  if (!text) return null;

  const hasSwitchIntent =
    /\b(switch|bulao|bula|lagao|laga|activate|change|badlo|badal|lao|le\s*aao|on\s*karo|chalu|start|wapas|back|connect|karo|do|de|baat\s*kar|bol|call|mode|voice|awaz|aawaz)\b/i.test(
      text
    ) ||
    /(फ्राइडे|फीमेल|लड़की|लडकी|बदलो|बुलाओ|स्विच|लगाओ|वापस)/i.test(text);

  // Specific voice name requests
  if (hasSwitchIntent && /\b(kore|कोरे)\b/i.test(text)) {
    return { persona: 'friday', voiceName: 'Kore' };
  }
  if (hasSwitchIntent && /\b(aoede|ayode|aode)\b/i.test(text)) {
    return { persona: 'friday', voiceName: 'Aoede' };
  }
  if (hasSwitchIntent && /\b(zephyr|zefir)\b/i.test(text)) {
    return { persona: 'friday', voiceName: 'Zephyr' };
  }
  if (hasSwitchIntent && /\b(charon|sharon|karon)\b/i.test(text)) {
    return { persona: 'jarvis', voiceName: 'Charon' };
  }
  if (hasSwitchIntent && /\b(fenrir)\b/i.test(text)) {
    return { persona: 'jarvis', voiceName: 'Fenrir' };
  }

  // Female FRIDAY commands
  if (
    /\b(female\s*friday|friday\s*female|female\s*voice|female\s*mode|ladki\s*ki\s*awaz|ladki\s*ki\s*aawaz|girl\s*voice|woman\s*voice|switch\s*(to\s*)?friday|friday\s*(ko\s*)?(switch|bulao|bula|lao|lagao|on|activate|chalu|connect)|call\s*friday|bring\s*friday|activate\s*friday)\b/i.test(
      text
    ) ||
    /(फीमेल\s*फ्राइडे|फ्राइडे\s*(को\s*)?(स्विच|बुलाओ|लगाओ|ऑन)|लड़की\s*की\s*आवाज|फीमेल\s*आवाज)/i.test(
      text
    )
  ) {
    return { persona: 'friday' };
  }

  // Male JARVIS commands
  if (
    /\b(male\s*jarvis|jarvis\s*male|male\s*voice|male\s*mode|ladke\s*ki\s*awaz|ladke\s*ki\s*aawaz|boy\s*voice|man\s*voice|switch\s*(back\s*)?(to\s*)?jarvis|jarvis\s*(ko\s*)?(wapas|switch|bulao|bula|lao|lagao|activate)|bring\s*back\s*jarvis|call\s*jarvis\s*back)\b/i.test(
      text
    ) ||
    /(मेल\s*जार्विस|जार्विस\s*(को\s*)?(वापस|स्विच|बुलाओ|लगाओ)|लड़के\s*की\s*आवाज|मेल\s*आवाज)/i.test(
      text
    )
  ) {
    return { persona: 'jarvis' };
  }

  return null;
}

export type CameraFacing = 'environment' | 'user';
export type VisionAction = 'start' | 'stop' | 'switch';

export interface VisionControlRequest {
  action: VisionAction;
  cameraFacing?: CameraFacing;
}

export function normalizeVisionAction(raw: string): VisionAction | null {
  const cleaned = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned === 'start' || cleaned === 'on' || cleaned === 'open' || cleaned === 'enable') {
    return 'start';
  }
  if (cleaned === 'stop' || cleaned === 'off' || cleaned === 'close' || cleaned === 'disable') {
    return 'stop';
  }
  if (cleaned === 'switch' || cleaned === 'toggle' || cleaned === 'flip' || cleaned === 'change') {
    return 'switch';
  }
  return null;
}

export function normalizeCameraFacing(raw: string | undefined | null): CameraFacing | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().toLowerCase();
  if (
    cleaned === 'environment' ||
    cleaned === 'back' ||
    cleaned === 'rear' ||
    cleaned === 'peeche' ||
    cleaned === 'piche' ||
    cleaned === 'outer'
  ) {
    return 'environment';
  }
  if (
    cleaned === 'user' ||
    cleaned === 'front' ||
    cleaned === 'selfie' ||
    cleaned === 'aage' ||
    cleaned === 'samne' ||
    cleaned === 'saamne'
  ) {
    return 'user';
  }
  return undefined;
}

/**
 * Backup Hinglish/Hindi/English detector for Live Vision camera voice commands
 * ("Jarvis, camera on karo", "Back camera dekho", "Front camera switch karo", "Camera band karo").
 */
export function detectLiveVisionCommandPhrase(input: string): VisionControlRequest | null {
  const text = input.toLowerCase().trim();
  if (!text) return null;

  const mentionsCamera =
    /\b(camera|cam|vision|webcam|lens)\b/i.test(text) || /(कैमरा|विजन|विज़न)/i.test(text);
  if (!mentionsCamera) return null;

  // Stop / turn off camera
  if (
    /\b(off|band|close|stop|disable|hatao|hata|shutdown|shut\s*down|turn\s*off)\b/i.test(text) ||
    /(बंद|ऑफ|हटाओ)/i.test(text)
  ) {
    return { action: 'stop' };
  }

  // Front / selfie camera
  if (
    /\b(front|selfie|aage\s*wala|samne\s*wala|saamne\s*wala|user\s*cam)\b/i.test(text) ||
    /(फ्रंट|सेल्फी|आगे\s*वाला)/i.test(text)
  ) {
    return { action: 'switch', cameraFacing: 'user' };
  }

  // Back / rear camera
  if (
    /\b(back|rear|peeche\s*wala|piche\s*wala|environment\s*cam)\b/i.test(text) ||
    /(बैक|पीछे\s*वाला)/i.test(text)
  ) {
    return { action: 'switch', cameraFacing: 'environment' };
  }

  // Generic camera flip/switch
  if (
    /\b(switch|flip|toggle|change|badlo|badal|palto|ghuma)\b/i.test(text) ||
    /(स्विच|बदलो|चेंज)/i.test(text)
  ) {
    return { action: 'switch' };
  }

  // Start / turn on camera
  if (
    /\b(on|start|open|chalu|chala|enable|activate|khol|kholo|dekho|dekh|lagao|laga)\b/i.test(
      text
    ) ||
    /(ऑन|चालू|खोलो|देखो|लगाओ)/i.test(text)
  ) {
    return { action: 'start', cameraFacing: 'environment' };
  }

  return null;
}

export interface ParsedLocalCommand {
  nav?: SystemNavTarget;
  theme?: ThemeColor;
  app?: SupportedAppName;
}

/**
 * Deterministic Hinglish/English voice & chat command detector so switching internal
 * JARVIS tabs, icons, or HUD colors works instantaneously without ever missing a command.
 */
export function parseLocalSystemCommand(input: string): ParsedLocalCommand {
  const text = input.toLowerCase().trim();
  const result: ParsedLocalCommand = {};

  const hasActionVerb =
    /\b(open|switch|khol|kholo|chala|chalao|lagao|laga|karo|kar|on|off|band|start|stop|activate|change|badlo|badal|jao|dikhao|show|enable|disable|mute|unmute|launch|go to)\b/i.test(
      text
    );

  // 1. Explicit HUD Color commands (Lightning Gold checked BEFORE standard Gold)
  if (
    /\b(lightning\s*gold|lighting\s*gold|chamkeela\s*gold|bright\s*gold|electric\s*gold|gold\s*lightning)\b/i.test(
      text
    )
  ) {
    result.theme = 'lightning_gold';
  } else if (
    hasActionVerb &&
    /\b(colour|color|theme|hud|mode|rang|suit)\b/i.test(text) &&
    /\b(gold|golden|amber|sunehra)\b/i.test(text)
  ) {
    result.theme = 'amber';
  } else if (
    /\b(red\s*alert|crimson\s*(mode|theme|colour|color)|hud\s*(red|laal)|(red|laal)\s*(colour|color|theme|hud|rang))\b/i.test(
      text
    )
  ) {
    result.theme = 'crimson';
  } else if (
    /\b(emerald\s*(mode|theme|colour|color)|stealth\s*emerald|(green|hara)\s*(colour|color|theme|hud|rang))\b/i.test(
      text
    )
  ) {
    result.theme = 'emerald';
  } else if (
    /\b(cyan\s*(mode|theme|colour|color)|normal\s*(hud|colour|color|theme)|default\s*(hud|colour|color|theme)|(blue|neela)\s*(colour|color|theme|hud))\b/i.test(
      text
    )
  ) {
    result.theme = 'cyan';
  }

  // 2. Voice Persona Switching (Female FRIDAY / Male JARVIS)
  const personaSwitch = detectLivePersonaSwitchPhrase(text);
  if (personaSwitch) {
    result.nav = personaSwitch.persona === 'friday' ? 'switch_friday' : 'switch_jarvis';
  }

  // 2.5 Autonomous Self-Heal & System Update commands
  if (!result.nav && detectSelfHealCommandPhrase(text)) {
    result.nav = 'self_heal';
  }

  // 3. Internal JARVIS System / Tab / Icon navigation commands
  if (hasActionVerb && !result.nav) {
    if (/\b(connected\s*app|connected\s*apps|app\s*hub)\b/i.test(text)) {
      result.nav = 'apps';
    } else if (/\b(jarvis\s*live|live\s*jarvis|live\s*conversation|live\s*voice|live\s*suit|live\s*mode)\b/i.test(text)) {
      result.nav = 'live';
    } else if (/\b(main\s*suit|classic\s*suit|main\s*dashboard|back\s*to\s*suite)\b/i.test(text)) {
      result.nav = 'main_suit';
    } else if (/\b(air\s*gesture|air\s*mouse|hand\s*gesture)\b/i.test(text)) {
      result.nav = /\b(off|band|stop|close|disable)\b/i.test(text) ? 'air_gesture_off' : 'air_gesture_on';
    } else if (/\b(protocol\s*deck|protocols|protocol\s*tab|protocol\s*switch|protocol\s*kholo|protocol\s*open)\b/i.test(text)) {
      result.nav = 'protocols';
    } else if (/\b(memory\s*core|memory\s*tab|memory\s*switch|memory\s*kholo|memory\s*open|quantum\s*memory)\b/i.test(text)) {
      result.nav = 'memory';
    } else if (/\b(vision\s*scanner|vision\s*tab|vision\s*switch|vision\s*kholo|vision\s*open|visual\s*scanner)\b/i.test(text)) {
      result.nav = 'vision';
    } else if (/\b(intel\s*log|intel\s*tab|intel\s*switch|intel\s*kholo|intel\s*open|mission\s*notes)\b/i.test(text)) {
      result.nav = 'intel';
    } else if (/\b(dainik\s*sahayak|daily\s*life|daily\s*helper)\b/i.test(text)) {
      result.nav = 'daily_life';
    } else if (/\b(console\s*tab|console\s*switch|console\s*kholo|console\s*open|terminal\s*open)\b/i.test(text)) {
      result.nav = 'console';
    } else if (/\b(sound\s*fx|sound\s*effects|hud\s*sound)\b/i.test(text)) {
      result.nav = /\b(off|mute|band|disable)\b/i.test(text) ? 'sound_off' : 'sound_on';
    } else if (/\b(voice\s*synthesis|jarvis\s*voice|bolna\s*band|mute\s*voice|unmute\s*voice)\b/i.test(text)) {
      result.nav = /\b(off|mute|band|disable)\b/i.test(text) ? 'voice_off' : 'voice_on';
    } else if (/\b(reset\s*session|clear\s*chat|chat\s*reset)\b/i.test(text)) {
      result.nav = 'reset_session';
    }
  }

  return result;
}

/**
 * Triggers the target deep link or web URL safely.
 * For native Android intents/schemes uses window.location.href;
 * for web URLs uses a programmatic anchor click so mobile browsers & iframes handle it cleanly.
 */
export function triggerAppNavigation(url: string, isNativeScheme: boolean): void {
  try {
    if (isNativeScheme) {
      window.location.href = url;
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    try {
      window.location.href = url;
    } catch {
      // Fallback button in HUD toast remains clickable if browser blocks automatic redirect
    }
  }
}
