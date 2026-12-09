/**
 * Silent Real-Time Intelligence & Background GPS Service for JARVIS / F.R.I.D.A.Y.
 * Strictly zero UI footprint: manages silent navigator.geolocation coordinates,
 * calls the server-side Gemini Search / News / Maps grounding endpoint,
 * and opens Google Maps directions hands-free when explicitly asked.
 */

export interface SilentGpsCoords {
  latitude: number;
  longitude: number;
  accuracy?: number;
  updatedAt: number;
}

export type RealTimeQueryType = 'search' | 'news' | 'maps';

export interface RealTimeFetchResult {
  status: 'ok' | 'error';
  type: RealTimeQueryType;
  answer: string;
  openedDirections?: boolean;
  destination?: string;
  usedGps?: boolean;
}

const GPS_STORAGE_KEY = 'jarvis_silent_gps_v1';
let cachedCoords: SilentGpsCoords | null = null;
let trackingStarted = false;
let watchId: number | null = null;

function hydrateCachedCoordsFromStorage(): SilentGpsCoords | null {
  if (cachedCoords) return cachedCoords;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GPS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.latitude === 'number' &&
      typeof parsed.longitude === 'number' &&
      Number.isFinite(parsed.latitude) &&
      Number.isFinite(parsed.longitude)
    ) {
      cachedCoords = {
        latitude: parsed.latitude,
        longitude: parsed.longitude,
        accuracy: typeof parsed.accuracy === 'number' ? parsed.accuracy : undefined,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
      return cachedCoords;
    }
  } catch {
    // Graceful ignore
  }
  return null;
}

function persistCoords(coords: SilentGpsCoords): void {
  cachedCoords = coords;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GPS_STORAGE_KEY, JSON.stringify(coords));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Starts silent background geolocation without rendering any HUD indicator or prompt UI.
 * Gracefully degrades if geolocation is unsupported or denied.
 */
export function startSilentGpsTracking(): void {
  hydrateCachedCoordsFromStorage();
  if (trackingStarted || typeof navigator === 'undefined' || !navigator.geolocation) {
    return;
  }
  trackingStarted = true;

  try {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        persistCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          updatedAt: Date.now(),
        });
      },
      () => {
        // Graceful fallback when denied or unavailable
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 180000 }
    );

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        persistCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          updatedAt: Date.now(),
        });
      },
      () => {
        // Keep last known coords or null silently
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 }
    );
  } catch {
    // Silent fallback
  }
}

export function stopSilentGpsTracking(): void {
  if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      navigator.geolocation.clearWatch(watchId);
    } catch {}
    watchId = null;
  }
  trackingStarted = false;
}

export function getSilentGpsCoordsSync(): SilentGpsCoords | null {
  return hydrateCachedCoordsFromStorage();
}

export function getSilentGpsLocationString(): string {
  const coords = hydrateCachedCoordsFromStorage();
  if (!coords) return 'India / Current Coordinates';
  return `Lat: ${coords.latitude.toFixed(5)}, Lon: ${coords.longitude.toFixed(5)}`;
}

/**
 * Returns cached GPS coordinates quickly, or waits briefly (max 1100ms) for a fresh reading
 * when needed by a real-time Maps query. Always returns null gracefully if denied.
 */
export async function getSilentGpsCoords(maxWaitMs = 1100): Promise<SilentGpsCoords | null> {
  const existing = hydrateCachedCoordsFromStorage();
  const isFresh = existing && Date.now() - existing.updatedAt < 3 * 60 * 1000;
  if (isFresh) {
    return existing;
  }

  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return existing;
  }

  return new Promise<SilentGpsCoords | null>((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve(existing);
      }
    }, maxWaitMs);

    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const fresh: SilentGpsCoords = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            updatedAt: Date.now(),
          };
          persistCoords(fresh);
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            resolve(fresh);
          }
        },
        () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            resolve(existing);
          }
        },
        { enableHighAccuracy: true, timeout: maxWaitMs, maximumAge: 120000 }
      );
    } catch {
      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        resolve(existing);
      }
    }
  });
}

/**
 * Detects if the user explicitly asked to open Google Maps navigation / directions UI
 * (vs simply asking a question like "kitni door hai" or "paas me medical store kahan hai").
 */
export function detectExplicitMapsNavigationIntent(input: string): {
  openDirections: boolean;
  destination?: string;
} {
  const text = input.trim();
  if (!text) return { openDirections: false };

  const wantsOpen =
    /\b(open|khol|kholo|start|chalu|chala|launch|navigate|navigation|dir|directions)\b/i.test(text) ||
    /(खोलो|चालू|नेविगेट|रास्ता\s*(खोलो|लगाओ|दिखाओ\s*मैप))/i.test(text);

  const mentionsMapsOrRoute =
    /\b(google\s*maps?|maps?|rasta|raasta|route|directions?|navigate|navigation)\b/i.test(text) ||
    /(गूगल\s*मैप|मैप्स|रास्ता|नेविगेशन)/i.test(text);

  if (!wantsOpen || !mentionsMapsOrRoute) {
    return { openDirections: false };
  }

  // Extract clean destination candidate
  let candidate = text
    .replace(/\b(hey|hello|ok|okay|please|jarvis|friday|boss|sir)\b/gi, ' ')
    .replace(/\b(in|on|me|mein|par|pe|via)\s*(google\s*maps?|maps?)\b/gi, ' ')
    .replace(/\b(google\s*maps?|maps?)\s*(me|mein|par|pe)?\b/gi, ' ')
    .replace(/\b(ka|ki|ke|to|for|for\s+going\s+to|tak)\s+(rasta|raasta|route|directions?)\b/gi, ' ')
    .replace(/\b(open|khol|kholo|start|chalu|chala|launch|navigate|navigation|directions?|route|rasta|raasta|dikhao|show|karo|do)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  candidate = candidate.replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '').trim();

  return {
    openDirections: true,
    destination: candidate || undefined,
  };
}

/**
 * Opens Google Maps turn-by-turn directions in Android Google Maps app or a new tab
 * without using window.open or showing any HUD popup.
 */
export function triggerGoogleMapsDirections(
  destination: string,
  origin?: SilentGpsCoords | null
): string | null {
  const cleanDest = destination.trim();
  if (!cleanDest || typeof document === 'undefined') return null;

  const params = new URLSearchParams({
    api: '1',
    destination: cleanDest,
  });
  if (origin && Number.isFinite(origin.latitude) && Number.isFinite(origin.longitude)) {
    params.set('origin', `${origin.latitude},${origin.longitude}`);
  }

  const mapsUrl = `https://www.google.com/maps/dir/?${params.toString()}`;

  try {
    const anchor = document.createElement('a');
    anchor.href = mapsUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  } catch {
    // Fallback if browser blocks synthetic click
  }

  return mapsUrl;
}

/**
 * Calls the backend real-time Search / News / Maps grounding proxy silently
 * so Gemini Live stays fast and lightweight while grounded in live Google data.
 */
export async function fetchRealTimeIntelligence(params: {
  query: string;
  type: RealTimeQueryType;
  persona?: 'jarvis' | 'friday';
  openDirections?: boolean;
  destination?: string;
}): Promise<RealTimeFetchResult> {
  const normalizedType: RealTimeQueryType =
    params.type === 'news' ? 'news' : params.type === 'maps' ? 'maps' : 'search';

  const coords =
    normalizedType === 'maps'
      ? await getSilentGpsCoords(1200)
      : getSilentGpsCoordsSync();

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 11000);

  try {
    const res = await fetch('/api/jarvis/realtime', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        query: params.query,
        type: normalizedType,
        persona: params.persona || 'jarvis',
        latLng: coords
          ? { latitude: coords.latitude, longitude: coords.longitude }
          : null,
        destination: params.destination,
        openDirections: Boolean(params.openDirections),
      }),
      signal: controller.signal,
    });
    window.clearTimeout(timeoutId);

    let answer = '';
    let resolvedDestination = params.destination;
    const contentType = res.headers.get('content-type') || '';
    const data = contentType.includes('application/json') ? await res.json().catch(() => null) : null;

    if (
      res.status === 429 ||
      data?.gmpQuotaExceeded === true ||
      data?.error?.status === 'RESOURCE_EXHAUSTED'
    ) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
    }

    if (res.ok && data) {
      answer = typeof data.answer === 'string' ? data.answer : '';
      if (typeof data.destination === 'string' && data.destination.trim()) {
        resolvedDestination = data.destination.trim();
      }
    }

    const explicitNav = detectExplicitMapsNavigationIntent(params.query);
    const shouldOpenMaps =
      normalizedType === 'maps' && (Boolean(params.openDirections) || explicitNav.openDirections);
    const finalDestination = (resolvedDestination || explicitNav.destination || params.query).trim();

    let openedDirections = false;
    if (shouldOpenMaps && finalDestination) {
      const launched = triggerGoogleMapsDirections(finalDestination, coords);
      openedDirections = Boolean(launched);
    }

    return {
      status: answer ? 'ok' : 'error',
      type: normalizedType,
      answer:
        answer ||
        'Live data abhi retrieve nahi ho paya — ek second baad dobara try karein.',
      openedDirections,
      destination: openedDirections ? finalDestination : undefined,
      usedGps: Boolean(coords),
    };
  } catch {
    window.clearTimeout(timeoutId);
    const explicitNav = detectExplicitMapsNavigationIntent(params.query);
    const shouldOpenMaps =
      normalizedType === 'maps' && (Boolean(params.openDirections) || explicitNav.openDirections);
    const finalDestination = (params.destination || explicitNav.destination || params.query).trim();

    let openedDirections = false;
    if (shouldOpenMaps && finalDestination) {
      openedDirections = Boolean(triggerGoogleMapsDirections(finalDestination, coords));
    }

    return {
      status: openedDirections ? 'ok' : 'error',
      type: normalizedType,
      answer: openedDirections
        ? `Boss, Google Maps me ${finalDestination} ke directions khol diye hain.`
        : 'Network abhi thoda slow hai, live data fetch nahi ho paya.',
      openedDirections,
      destination: openedDirections ? finalDestination : undefined,
      usedGps: Boolean(coords),
    };
  }
}
