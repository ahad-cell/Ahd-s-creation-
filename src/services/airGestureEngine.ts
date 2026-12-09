export interface HandLandmark {
  x: number;
  y: number;
  z: number;
}

export type GestureMode =
  | 'IDLE'
  | 'POINTER'
  | 'PINCH_CLICK'
  | 'SCROLL_UP'
  | 'SCROLL_DOWN'
  | 'FIST_HOLD';

export interface GestureFrameOutput {
  mode: GestureMode;
  cursorX: number;
  cursorY: number;
  pinchRatio: number;
  shouldClick: boolean;
  scrollDeltaY: number;
  statusText: string;
  actionLabel: string;
}

export interface FingerStates {
  indexUp: boolean;
  middleUp: boolean;
  ringUp: boolean;
  pinkyUp: boolean;
  extendedCount: number;
}

function dist2D(a: HandLandmark, b: HandLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Determines which non-thumb fingers are extended using wrist-relative radial distance.
 * This is invariant to hand rotation and camera distance (unlike raw y-coordinate deltas).
 */
export function detectFingerStates(landmarks: HandLandmark[]): FingerStates {
  const wrist = landmarks[0];

  const isFingerExtended = (tipIdx: number, pipIdx: number, mcpIdx: number): boolean => {
    const tip = landmarks[tipIdx];
    const pip = landmarks[pipIdx];
    const mcp = landmarks[mcpIdx];

    const tipToWrist = dist2D(tip, wrist);
    const pipToWrist = dist2D(pip, wrist);
    const mcpToWrist = dist2D(mcp, wrist);

    // Finger is extended when tip is clearly farther from wrist than PIP and MCP joints
    return tipToWrist > pipToWrist * 1.12 && tipToWrist > mcpToWrist * 1.25;
  };

  const indexUp = isFingerExtended(8, 6, 5);
  const middleUp = isFingerExtended(12, 10, 9);
  const ringUp = isFingerExtended(16, 14, 13);
  const pinkyUp = isFingerExtended(20, 18, 17);

  const extendedCount =
    (indexUp ? 1 : 0) + (middleUp ? 1 : 0) + (ringUp ? 1 : 0) + (pinkyUp ? 1 : 0);

  return { indexUp, middleUp, ringUp, pinkyUp, extendedCount };
}

/**
 * Maps normalized camera coordinates inside an ergonomic active zone [margin .. 1-margin]
 * to full viewport coordinates [0 .. width/height], so users can comfortably click edges & corners.
 */
export function mapToViewport(
  normX: number,
  normY: number,
  viewportW: number,
  viewportH: number
): { x: number; y: number } {
  const marginX = 0.13;
  const marginTop = 0.12;
  const marginBottom = 0.16;

  // Mirror X for natural front-camera reflection
  const mirroredX = 1 - normX;
  const clampedX = Math.max(0, Math.min(1, (mirroredX - marginX) / (1 - 2 * marginX)));
  const clampedY = Math.max(
    0,
    Math.min(1, (normY - marginTop) / (1 - marginTop - marginBottom))
  );

  return {
    x: clampedX * viewportW,
    y: clampedY * viewportH,
  };
}

/**
 * Stateful Air Gesture processor with:
 * - Velocity-adaptive cursor smoothing (rock-steady on small buttons, fast on wide sweeps)
 * - Scale-invariant normalized pinch detection with hysteresis & rising-edge click trigger
 * - Anti-pinch-drift stabilization (locks cursor slightly as fingers close for a click)
 * - Dedicated two-finger Peace-Sign scrolling (eliminates accidental scroll while pointing)
 * - Fist-hold pause mode
 */
export class AirGestureEngine {
  private cursorX: number;
  private cursorY: number;
  private initializedCursor = false;

  private isPinching = false;
  private pinchConfirmFrames = 0;
  private lastClickAtMs = 0;

  private scrollAnchorY: number | null = null;
  private scrollModeFrames = 0;

  constructor(initialW = 1280, initialH = 720) {
    this.cursorX = initialW / 2;
    this.cursorY = initialH / 2;
  }

  public resetTracking() {
    this.isPinching = false;
    this.pinchConfirmFrames = 0;
    this.scrollAnchorY = null;
    this.scrollModeFrames = 0;
  }

  public processLandmarks(
    landmarks: HandLandmark[],
    viewportW: number,
    viewportH: number,
    nowMs: number
  ): GestureFrameOutput {
    const wrist = landmarks[0];
    const thumbTip = landmarks[4];
    const indexMcp = landmarks[5];
    const indexTip = landmarks[8];
    const middleMcp = landmarks[9];
    const middleTip = landmarks[12];
    const pinkyMcp = landmarks[17];

    // Palm reference scale (invariant to distance from camera)
    const palmLength = dist2D(wrist, middleMcp);
    const palmWidth = dist2D(indexMcp, pinkyMcp);
    const palmScale = Math.max(0.06, Math.max(palmLength, palmWidth));

    const fingers = detectFingerStates(landmarks);

    // 2D pinch ratio (ignores noisy MediaPipe Z depth)
    const pinchDist = dist2D(indexTip, thumbTip);
    const pinchRatio = pinchDist / palmScale;

    // Pinch hysteresis thresholds
    const PINCH_ENGAGE = 0.34;
    const PINCH_RELEASE = 0.47;
    const PINCH_FREEZE_ZONE = 0.44;
    const CLICK_COOLDOWN_MS = 480;

    // 1. Check Fist Hold (all 4 main fingers curled, not pinching)
    const isFist = fingers.extendedCount === 0 && !this.isPinching && pinchRatio > 0.36;
    if (isFist) {
      this.scrollAnchorY = null;
      this.scrollModeFrames = 0;
      this.pinchConfirmFrames = 0;
      return {
        mode: 'FIST_HOLD',
        cursorX: this.cursorX,
        cursorY: this.cursorY,
        pinchRatio,
        shouldClick: false,
        scrollDeltaY: 0,
        statusText: 'FIST PAUSE · CURSOR LOCKED',
        actionLabel: 'PAUSED',
      };
    }

    // 2. Check Dedicated Two-Finger Scroll Gesture (Index + Middle extended, Ring + Pinky curled, not pinching)
    const isTwoFingerScrollPose =
      fingers.indexUp &&
      fingers.middleUp &&
      !fingers.ringUp &&
      !fingers.pinkyUp &&
      !this.isPinching &&
      pinchRatio > 0.46;

    if (isTwoFingerScrollPose) {
      this.scrollModeFrames++;
      this.pinchConfirmFrames = 0;

      const avgScrollY = (indexTip.y + middleTip.y) * 0.5;
      if (this.scrollAnchorY === null || this.scrollModeFrames <= 2) {
        this.scrollAnchorY = avgScrollY;
      }

      // Vertical displacement from where user raised the 2-finger scroll pose
      const offsetY = avgScrollY - this.scrollAnchorY;
      const deadzone = 0.032;
      let scrollDeltaY = 0;
      let mode: GestureMode = 'POINTER';
      let statusText = '2-FINGER SCROLL · MOVE UP/DOWN';
      let actionLabel = 'SCROLL READY';

      if (offsetY > deadzone) {
        // Hand moved lower -> scroll page DOWN smoothly
        const strength = Math.min(1, (offsetY - deadzone) / 0.16);
        scrollDeltaY = Math.round(7 + strength * 28);
        mode = 'SCROLL_DOWN';
        statusText = 'AIR SCROLL DOWN';
        actionLabel = 'SCROLL ↓';
      } else if (offsetY < -deadzone) {
        // Hand moved higher -> scroll page UP smoothly
        const strength = Math.min(1, (-offsetY - deadzone) / 0.16);
        scrollDeltaY = -Math.round(7 + strength * 28);
        mode = 'SCROLL_UP';
        statusText = 'AIR SCROLL UP';
        actionLabel = 'SCROLL ↑';
      }

      return {
        mode,
        cursorX: this.cursorX,
        cursorY: this.cursorY,
        pinchRatio,
        shouldClick: false,
        scrollDeltaY,
        statusText,
        actionLabel,
      };
    }

    // Exit scroll mode cleanly when leaving 2-finger pose
    this.scrollAnchorY = null;
    this.scrollModeFrames = 0;

    // 3. Pointer Movement with Velocity-Adaptive Smoothing + Pinch-Drift Stabilization
    // Use index tip normally, stabilized smoothly as thumb approaches index for click
    const mapped = mapToViewport(indexTip.x, indexTip.y, viewportW, viewportH);

    if (!this.initializedCursor) {
      this.cursorX = mapped.x;
      this.cursorY = mapped.y;
      this.initializedCursor = true;
    } else {
      const dx = mapped.x - this.cursorX;
      const dy = mapped.y - this.cursorY;
      const movePx = Math.hypot(dx, dy);

      // Freeze micro-drift when fingers are actively closing into a pinch click
      const inPinchZone = this.isPinching || pinchRatio < PINCH_FREEZE_ZONE;
      if (!inPinchZone || movePx > 28) {
        // Deadzone kills 1-2px webcam sensor jitter
        if (movePx > 2.2) {
          const speedNorm = Math.min(1, movePx / 120);
          const alpha = inPinchZone ? 0.1 : 0.16 + speedNorm * 0.36;
          this.cursorX += dx * alpha;
          this.cursorY += dy * alpha;
        }
      }
    }

    // Clamp cleanly inside viewport
    this.cursorX = Math.max(0, Math.min(viewportW - 1, this.cursorX));
    this.cursorY = Math.max(0, Math.min(viewportH - 1, this.cursorY));

    // 4. Pinch Click State Machine (Hysteresis + 2-frame debounce + Rising-edge click)
    let shouldClick = false;
    if (!this.isPinching) {
      if (pinchRatio < PINCH_ENGAGE) {
        this.pinchConfirmFrames++;
        if (this.pinchConfirmFrames >= 2) {
          this.isPinching = true;
          this.pinchConfirmFrames = 0;
          if (nowMs - this.lastClickAtMs >= CLICK_COOLDOWN_MS) {
            this.lastClickAtMs = nowMs;
            shouldClick = true;
          }
        }
      } else {
        this.pinchConfirmFrames = 0;
      }
    } else if (pinchRatio > PINCH_RELEASE) {
      this.isPinching = false;
      this.pinchConfirmFrames = 0;
    }

    if (this.isPinching || shouldClick) {
      return {
        mode: 'PINCH_CLICK',
        cursorX: this.cursorX,
        cursorY: this.cursorY,
        pinchRatio,
        shouldClick,
        scrollDeltaY: 0,
        statusText: shouldClick ? 'PINCH CLICK TRIGGERED!' : 'PINCH HELD · RELEASE TO RE-CLICK',
        actionLabel: 'CLICK!',
      };
    }

    return {
      mode: 'POINTER',
      cursorX: this.cursorX,
      cursorY: this.cursorY,
      pinchRatio,
      shouldClick: false,
      scrollDeltaY: 0,
      statusText: 'POINTER ACTIVE · PINCH TO CLICK',
      actionLabel: 'MOVE',
    };
  }
}

/**
 * Finds the best interactive DOM element at (x, y) — fixes SVG/span child click failures.
 */
export function resolveClickableElementAt(x: number, y: number): HTMLElement | null {
  const raw = document.elementFromPoint(x, y);
  if (!raw) return null;

  const interactive = raw.closest(
    'button, a, input, select, textarea, label, [role="button"], [tabindex]:not([tabindex="-1"])'
  );
  if (interactive instanceof HTMLElement) {
    return interactive;
  }
  if (raw instanceof HTMLElement) {
    return raw;
  }
  return raw.parentElement;
}

/**
 * Dispatches a reliable synthetic click sequence (pointer + mouse + native click/focus)
 * so React handlers, buttons, tabs, inputs, and selects all respond reliably.
 */
export function triggerAirClickAt(x: number, y: number): HTMLElement | null {
  const target = resolveClickableElementAt(x, y);
  if (!target) return null;

  const commonInit: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    view: window,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: 1,
  };

  try {
    if (typeof PointerEvent !== 'undefined') {
      target.dispatchEvent(new PointerEvent('pointerdown', { ...commonInit, pointerType: 'mouse', isPrimary: true }));
    }
    target.dispatchEvent(new MouseEvent('mousedown', commonInit));
    if (typeof PointerEvent !== 'undefined') {
      target.dispatchEvent(new PointerEvent('pointerup', { ...commonInit, buttons: 0, pointerType: 'mouse', isPrimary: true }));
    }
    target.dispatchEvent(new MouseEvent('mouseup', { ...commonInit, buttons: 0 }));
    target.click();
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement ||
      target instanceof HTMLButtonElement
    ) {
      target.focus({ preventScroll: true });
    }
  } catch {
    try {
      target.click();
    } catch {}
  }

  return target;
}

/**
 * Scrolls the nearest scrollable container under the cursor (e.g., Jarvis Chat Box or Console),
 * falling back smoothly to the main window when the container is at its scroll boundary.
 */
export function triggerAirScrollAt(x: number, y: number, deltaY: number): void {
  if (deltaY === 0) return;

  let el = document.elementFromPoint(x, y) as HTMLElement | null;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    const overflowY = style.overflowY;
    const isScrollable =
      (overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 4;

    if (isScrollable) {
      const canScrollDown = deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1;
      const canScrollUp = deltaY < 0 && el.scrollTop > 1;
      if (canScrollDown || canScrollUp) {
        el.scrollTop += deltaY;
        return;
      }
    }
    el = el.parentElement;
  }

  window.scrollBy({ top: deltaY, left: 0, behavior: 'auto' });
}
