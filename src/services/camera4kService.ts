import { CameraFacing } from './jarvisAgentTools';

export interface CameraOpticalStats {
  width: number;
  height: number;
  frameRate: number;
  tierLabel: '4K UHD' | '2K QHD' | '1080P FHD' | '720P HD' | 'HD';
  facing: CameraFacing;
  supportsZoom: boolean;
  zoomMin: number;
  zoomMax: number;
  zoomStep: number;
  currentZoom: number;
  supportsTorch: boolean;
}

export interface Acquired4KCameraResult {
  stream: MediaStream;
  stats: CameraOpticalStats;
}

type ExtendedCapabilities = MediaTrackCapabilities & {
  focusMode?: string[];
  exposureMode?: string[];
  whiteBalanceMode?: string[];
  sharpness?: { min?: number; max?: number; step?: number };
  zoom?: { min?: number; max?: number; step?: number };
  torch?: boolean;
  resizeMode?: string[];
};

type ExtendedSettings = MediaTrackSettings & {
  zoom?: number;
};

function computeTierLabel(width: number, height: number): CameraOpticalStats['tierLabel'] {
  const longEdge = Math.max(width, height);
  const shortEdge = Math.min(width, height);
  if (longEdge >= 3200 || shortEdge >= 1800) return '4K UHD';
  if (longEdge >= 2200 || shortEdge >= 1300) return '2K QHD';
  if (longEdge >= 1600 || shortEdge >= 950) return '1080P FHD';
  if (longEdge >= 1100 || shortEdge >= 650) return '720P HD';
  return 'HD';
}

/**
 * Applies hardware continuous autofocus, continuous exposure, continuous white balance,
 * native sensor pixel mapping (resizeMode: 'none'), and mild sharpness boost when supported.
 */
export async function applyHardwareOpticalOptimizations(track: MediaStreamTrack): Promise<void> {
  if (typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') {
    return;
  }

  let caps: ExtendedCapabilities = {};
  try {
    caps = (track.getCapabilities() || {}) as ExtendedCapabilities;
  } catch {
    return;
  }

  const advanced: Record<string, unknown> = {};

  if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
    advanced.focusMode = 'continuous';
  }
  if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
    advanced.exposureMode = 'continuous';
  }
  if (Array.isArray(caps.whiteBalanceMode) && caps.whiteBalanceMode.includes('continuous')) {
    advanced.whiteBalanceMode = 'continuous';
  }
  if (
    caps.sharpness &&
    typeof caps.sharpness.min === 'number' &&
    typeof caps.sharpness.max === 'number' &&
    caps.sharpness.max > caps.sharpness.min
  ) {
    // Subtle optical clarity boost (~65% of sensor sharpness range)
    const targetSharpness =
      caps.sharpness.min + (caps.sharpness.max - caps.sharpness.min) * 0.65;
    advanced.sharpness = targetSharpness;
  }

  // Try applying native uncropped sensor readout + hardware autofocus/exposure
  try {
    const constraints: MediaTrackConstraints & { resizeMode?: string } = {};
    if (Array.isArray(caps.resizeMode) && caps.resizeMode.includes('none')) {
      constraints.resizeMode = 'none';
    }
    if (Object.keys(advanced).length > 0) {
      constraints.advanced = [advanced as MediaTrackConstraintSet];
    }
    if (Object.keys(constraints).length > 0) {
      await track.applyConstraints(constraints);
    }
  } catch {
    // Fallback: apply individual properties safely so unsupported fields don't block autofocus
    for (const [key, value] of Object.entries(advanced)) {
      try {
        await track.applyConstraints({
          advanced: [{ [key]: value } as MediaTrackConstraintSet],
        });
      } catch {
        // Ignore unsupported constraint on this hardware
      }
    }
  }
}

export function readCameraOpticalStats(
  track: MediaStreamTrack | undefined,
  fallbackFacing: CameraFacing
): CameraOpticalStats {
  const settings = (track?.getSettings?.() || {}) as ExtendedSettings;
  let caps: ExtendedCapabilities = {};
  try {
    caps = (track?.getCapabilities?.() || {}) as ExtendedCapabilities;
  } catch {
    caps = {};
  }

  const width = settings.width || 1920;
  const height = settings.height || 1080;
  const frameRate = Math.round(settings.frameRate || 30);
  const facing: CameraFacing =
    settings.facingMode === 'user' || settings.facingMode === 'environment'
      ? settings.facingMode
      : fallbackFacing;

  const supportsZoom =
    Boolean(caps.zoom) &&
    typeof caps.zoom?.min === 'number' &&
    typeof caps.zoom?.max === 'number' &&
    caps.zoom.max > caps.zoom.min;

  return {
    width,
    height,
    frameRate,
    tierLabel: computeTierLabel(width, height),
    facing,
    supportsZoom,
    zoomMin: caps.zoom?.min ?? 1,
    zoomMax: caps.zoom?.max ?? 1,
    zoomStep: caps.zoom?.step ?? 0.1,
    currentZoom: typeof settings.zoom === 'number' ? settings.zoom : caps.zoom?.min ?? 1,
    supportsTorch: Boolean(caps.torch),
  };
}

export async function triggerHardwareRefocus(track: MediaStreamTrack | undefined): Promise<void> {
  if (!track || typeof track.getCapabilities !== 'function' || typeof track.applyConstraints !== 'function') {
    return;
  }
  try {
    const caps = (track.getCapabilities() || {}) as ExtendedCapabilities;
    if (Array.isArray(caps.focusMode)) {
      if (caps.focusMode.includes('single-shot')) {
        await track.applyConstraints({
          advanced: [{ focusMode: 'single-shot' } as MediaTrackConstraintSet],
        });
      }
      if (caps.focusMode.includes('continuous')) {
        window.setTimeout(() => {
          track
            .applyConstraints({
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            })
            .catch(() => {});
        }, 280);
      }
    }
  } catch {
    // Ignore if device manages focus automatically
  }
}

export async function applyCameraZoom(track: MediaStreamTrack | undefined, zoom: number): Promise<void> {
  if (!track || typeof track.applyConstraints !== 'function') return;
  try {
    await track.applyConstraints({
      advanced: [{ zoom } as MediaTrackConstraintSet],
    });
  } catch {
    // Ignore if zoom constraint fails
  }
}

export async function applyCameraTorch(track: MediaStreamTrack | undefined, enabled: boolean): Promise<boolean> {
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    await track.applyConstraints({
      advanced: [{ torch: enabled } as MediaTrackConstraintSet],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Acquires the clearest, smoothest 4K UHD 60fps camera stream the device supports,
 * gracefully cascading 4K (3840x2160) -> 2K (2560x1440) -> 1080p FHD -> universal fallback.
 */
export async function acquire4KCameraStream(
  requestedFacing: CameraFacing = 'environment'
): Promise<Acquired4KCameraResult> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('Camera access requires a secure HTTPS browser context.');
  }

  const constraintLadder: MediaStreamConstraints[] = [
    // Tier 1: True 4K UHD @ 60fps on exact requested lens
    {
      video: {
        facingMode: { exact: requestedFacing },
        width: { ideal: 3840 },
        height: { ideal: 2160 },
        frameRate: { ideal: 60, min: 24 },
      },
      audio: false,
    },
    // Tier 2: 4K UHD @ 60fps with ideal facing (handles single-lens desktops & Android WebViews)
    {
      video: {
        facingMode: { ideal: requestedFacing },
        width: { ideal: 3840 },
        height: { ideal: 2160 },
        frameRate: { ideal: 60 },
      },
      audio: false,
    },
    // Tier 3: Full HD 1080p @ 60fps smooth mode
    {
      video: {
        facingMode: { ideal: requestedFacing },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
        frameRate: { ideal: 60 },
      },
      audio: false,
    },
    // Tier 4: Single-camera desktop 4K UHD fallback without facingMode
    {
      video: {
        width: { ideal: 3840 },
        height: { ideal: 2160 },
        frameRate: { ideal: 60 },
      },
      audio: false,
    },
    // Tier 5: Universal fallback
    {
      video: true,
      audio: false,
    },
  ];

  let stream: MediaStream | null = null;
  let lastError: unknown = null;

  for (const constraints of constraintLadder) {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (stream && stream.getVideoTracks().length > 0) {
        break;
      }
    } catch (err: any) {
      lastError = err;
      // Do not retry if the user explicitly denied camera permission
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        throw err;
      }
    }
  }

  if (!stream) {
    throw lastError || new Error('Unable to initialize 4K camera stream.');
  }

  const videoTrack = stream.getVideoTracks()[0];
  if (videoTrack) {
    // Hint browser decoder/pipeline to prioritize smooth motion & crisp detail
    if ('contentHint' in videoTrack) {
      try {
        videoTrack.contentHint = 'detail';
      } catch {}
    }
    await applyHardwareOpticalOptimizations(videoTrack);
  }

  const stats = readCameraOpticalStats(videoTrack, requestedFacing);
  return { stream, stats };
}
