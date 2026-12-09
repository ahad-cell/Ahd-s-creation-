import React, { useEffect, useRef, useState } from 'react';
import { soundFx } from '../services/soundFx';
import {
  AirGestureEngine,
  GestureMode,
  HandLandmark,
  resolveClickableElementAt,
  triggerAirClickAt,
  triggerAirScrollAt,
} from '../services/airGestureEngine';
import {
  AlertTriangle,
  Hand,
  Maximize2,
  Minimize2,
  RefreshCw,
} from 'lucide-react';

interface AirGestureControllerProps {
  enabled: boolean;
  onToggle: () => void;
}

const MEDIAPIPE_HANDS_VERSION = '0.4.1675469240';
const MEDIAPIPE_HANDS_CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/hands@${MEDIAPIPE_HANDS_VERSION}`;

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function loadScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === 'true') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.crossOrigin = 'anonymous';
    script.async = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolve();
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(`Failed to load ${src}`));
    };
    document.head.appendChild(script);
  });
}

function drawHandOverlay(
  canvas: HTMLCanvasElement,
  landmarks: HandLandmark[] | null,
  mode: GestureMode
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle ergonomic active tracking zone guide
  const mx = w * 0.13;
  const mt = h * 0.12;
  const mb = h * 0.16;
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(mx, mt, w - mx * 2, h - mt - mb);
  ctx.setLineDash([]);

  if (!landmarks || landmarks.length < 21) return;

  const pt = (idx: number) => ({
    x: (1 - landmarks[idx].x) * w,
    y: landmarks[idx].y * h,
  });

  const strokeColor =
    mode === 'PINCH_CLICK'
      ? '#ffea00'
      : mode === 'SCROLL_UP' || mode === 'SCROLL_DOWN'
      ? '#34d399'
      : mode === 'FIST_HOLD'
      ? '#f59e0b'
      : '#00f0ff';

  // Draw hand skeleton bones
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (const [a, b] of HAND_CONNECTIONS) {
    const p1 = pt(a);
    const p2 = pt(b);
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
  }
  ctx.stroke();

  // Draw pinch line between thumb tip (4) and index tip (8)
  const thumb = pt(4);
  const index = pt(8);
  ctx.strokeStyle = mode === 'PINCH_CLICK' ? '#ffea00' : 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = mode === 'PINCH_CLICK' ? 2.5 : 1.25;
  ctx.beginPath();
  ctx.moveTo(thumb.x, thumb.y);
  ctx.lineTo(index.x, index.y);
  ctx.stroke();

  // Draw landmark joints
  for (let i = 0; i < landmarks.length; i++) {
    const p = pt(i);
    const isKeyTip = i === 4 || i === 8 || i === 12;
    ctx.fillStyle = isKeyTip ? '#ffffff' : strokeColor;
    ctx.beginPath();
    ctx.arc(p.x, p.y, isKeyTip ? 4 : 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export const AirGestureController: React.FC<AirGestureControllerProps> = ({ enabled, onToggle }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);

  const [isHandDetected, setIsHandDetected] = useState(false);
  const [gestureMode, setGestureMode] = useState<GestureMode>('IDLE');
  const [gestureStatus, setGestureStatus] = useState('INITIALIZING CAMERA...');
  const [lastAction, setLastAction] = useState('STANDBY');
  const [isHoveringClickable, setIsHoveringClickable] = useState(false);
  const [clickRipple, setClickRipple] = useState<{ id: number; x: number; y: number } | null>(null);
  const [hasError, setHasError] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let isMounted = true;
    let handsInstance: any = null;
    let mediaStream: MediaStream | null = null;
    let rafId = 0;
    let isProcessingFrame = false;
    let rippleTimer: number | null = null;

    const engine = new AirGestureEngine(window.innerWidth, window.innerHeight);

    // Track previous UI values to prevent 30fps redundant React re-renders
    let prevHandDetected = false;
    let prevMode: GestureMode = 'IDLE';
    let prevStatus = '';
    let prevAction = '';
    let prevHoverable = false;
    let lastHoverCheckMs = 0;

    const updateHandDetected = (v: boolean) => {
      if (v !== prevHandDetected) {
        prevHandDetected = v;
        setIsHandDetected(v);
      }
    };
    const updateMode = (v: GestureMode) => {
      if (v !== prevMode) {
        prevMode = v;
        setGestureMode(v);
      }
    };
    const updateStatus = (v: string) => {
      if (v !== prevStatus) {
        prevStatus = v;
        setGestureStatus(v);
      }
    };
    const updateAction = (v: string) => {
      if (v !== prevAction) {
        prevAction = v;
        setLastAction(v);
      }
    };
    const updateHoverable = (v: boolean) => {
      if (v !== prevHoverable) {
        prevHoverable = v;
        setIsHoveringClickable(v);
      }
    };

    setHasError(false);
    setErrorMessage('');
    updateHandDetected(false);
    updateMode('IDLE');
    updateStatus('REQUESTING CAMERA...');
    updateAction('STANDBY');

    const initGestureControl = async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          throw new Error('Camera access requires a secure HTTPS browser context.');
        }

        // Single clean getUserMedia call (no @mediapipe/camera_utils duplicate stream conflict)
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: {
              width: { ideal: 640 },
              height: { ideal: 480 },
              facingMode: { ideal: 'user' },
              frameRate: { ideal: 30, max: 30 },
            },
            audio: false,
          });
        } catch (camErr: any) {
          // Fallback to generic camera if facingMode constraint isn't supported
          try {
            mediaStream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } catch {
            if (isMounted) {
              setHasError(true);
              setErrorMessage(
                camErr?.name === 'NotAllowedError' || camErr?.name === 'PermissionDeniedError'
                  ? 'Camera permission denied. Allow camera access in browser settings and retry.'
                  : 'Camera unavailable or in use by another module.'
              );
              updateStatus('CAMERA ACCESS BLOCKED');
            }
            return;
          }
        }

        if (!isMounted) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }

        const videoEl = videoRef.current;
        if (!videoEl) return;

        videoEl.srcObject = mediaStream;
        await videoEl.play().catch(() => {});

        // Sync overlay canvas dimensions once video metadata loads
        const syncCanvasSize = () => {
          const canvas = overlayCanvasRef.current;
          if (!canvas) return;
          canvas.width = videoEl.videoWidth || 640;
          canvas.height = videoEl.videoHeight || 480;
        };
        if (videoEl.readyState >= 1) {
          syncCanvasSize();
        } else {
          videoEl.addEventListener('loadedmetadata', syncCanvasSize, { once: true });
        }

        updateStatus('LOADING HAND AI...');
        await loadScriptOnce(`${MEDIAPIPE_HANDS_CDN}/hands.js`);

        if (!isMounted) return;

        const win = window as any;
        if (!win.Hands) {
          setHasError(true);
          setErrorMessage('Could not initialize MediaPipe Hands AI.');
          updateStatus('AI LOAD FAILED');
          return;
        }

        handsInstance = new win.Hands({
          locateFile: (file: string) => `${MEDIAPIPE_HANDS_CDN}/${file}`,
        });

        handsInstance.setOptions({
          maxNumHands: 1,
          modelComplexity: 1,
          minDetectionConfidence: 0.6,
          minTrackingConfidence: 0.6,
        });

        handsInstance.onResults((results: any) => {
          if (!isMounted) return;

          const landmarks: HandLandmark[] | undefined = results?.multiHandLandmarks?.[0];
          const overlayCanvas = overlayCanvasRef.current;

          if (!landmarks || landmarks.length < 21) {
            engine.resetTracking();
            if (overlayCanvas) {
              drawHandOverlay(overlayCanvas, null, 'IDLE');
            }
            updateHandDetected(false);
            updateMode('IDLE');
            updateStatus('SHOW HAND TO CAMERA');
            updateAction('STANDBY');
            updateHoverable(false);
            return;
          }

          const now = performance.now();
          const frame = engine.processLandmarks(
            landmarks,
            window.innerWidth,
            window.innerHeight,
            now
          );

          if (overlayCanvas) {
            drawHandOverlay(overlayCanvas, landmarks, frame.mode);
          }

          // Exact centered cursor transform (never clobbers centering!)
          if (cursorRef.current) {
            cursorRef.current.style.transform = `translate3d(${frame.cursorX}px, ${frame.cursorY}px, 0) translate(-50%, -50%)`;
          }

          updateHandDetected(true);
          updateMode(frame.mode);
          updateStatus(frame.statusText);
          updateAction(frame.actionLabel);

          // Check hoverable target every ~90ms for visual lock-on feedback
          if (now - lastHoverCheckMs > 90) {
            lastHoverCheckMs = now;
            const hoverEl = resolveClickableElementAt(frame.cursorX, frame.cursorY);
            const isInteractive = Boolean(
              hoverEl &&
                hoverEl.matches(
                  'button, a, input, select, textarea, label, [role="button"], [tabindex]'
                )
            );
            updateHoverable(isInteractive);
          }

          // Execute Pinch Click
          if (frame.shouldClick) {
            soundFx.playClick();
            triggerAirClickAt(frame.cursorX, frame.cursorY);
            setClickRipple({ id: Date.now(), x: frame.cursorX, y: frame.cursorY });
            if (rippleTimer !== null) {
              window.clearTimeout(rippleTimer);
            }
            rippleTimer = window.setTimeout(() => setClickRipple(null), 380);
          }

          // Execute Smooth 2-Finger Scroll (scrolls inner chat/console or window)
          if (frame.scrollDeltaY !== 0) {
            triggerAirScrollAt(frame.cursorX, frame.cursorY, frame.scrollDeltaY);
          }
        });

        updateStatus('READY · RAISE HAND');

        // Guarded single-stream requestAnimationFrame loop
        const tick = async () => {
          if (!isMounted) return;
          if (
            !isProcessingFrame &&
            handsInstance &&
            videoRef.current &&
            videoRef.current.readyState >= 2 &&
            videoRef.current.videoWidth > 0
          ) {
            isProcessingFrame = true;
            try {
              await handsInstance.send({ image: videoRef.current });
            } catch {
              // Ignore transient frame drop errors
            } finally {
              isProcessingFrame = false;
            }
          }
          if (isMounted) {
            rafId = window.requestAnimationFrame(tick);
          }
        };

        rafId = window.requestAnimationFrame(tick);
      } catch (err: any) {
        console.warn('Air Gesture initialization error:', err);
        if (isMounted) {
          setHasError(true);
          setErrorMessage(err?.message || 'Unable to start Air Gesture tracking.');
          updateStatus('INIT ERROR');
        }
      }
    };

    void initGestureControl();

    return () => {
      isMounted = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      if (rippleTimer !== null) {
        window.clearTimeout(rippleTimer);
      }
      if (mediaStream) {
        mediaStream.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      if (handsInstance) {
        try {
          handsInstance.close();
        } catch {}
      }
    };
  }, [enabled, retryCount]);

  if (!enabled) return null;

  const cursorColorClass =
    gestureMode === 'PINCH_CLICK'
      ? 'bg-[#ffea00] border-white shadow-[0_0_20px_rgba(255,234,0,0.95)] scale-115'
      : gestureMode === 'SCROLL_UP' || gestureMode === 'SCROLL_DOWN'
      ? 'bg-emerald-400 border-white shadow-[0_0_18px_rgba(52,211,153,0.95)]'
      : gestureMode === 'FIST_HOLD'
      ? 'bg-amber-400 border-white shadow-[0_0_16px_rgba(245,158,11,0.9)]'
      : isHoveringClickable
      ? 'bg-[#00f0ff] border-white shadow-[0_0_22px_rgba(0,240,255,1)] scale-110'
      : 'bg-[#00f0ff] border-white shadow-[0_0_14px_rgba(0,240,255,0.85)]';

  return (
    <>
      {/* Stark Air Gesture Camera HUD Panel */}
      <div
        className={`fixed bottom-4 right-4 z-50 rounded-xl overflow-hidden border border-[#00f0ff]/75 bg-[#020914]/95 shadow-[0_0_32px_rgba(0,240,255,0.3)] backdrop-blur-md flex flex-col font-mono-tech text-xs transition-all ${
          isExpanded
            ? 'w-[calc(100vw-2rem)] sm:w-[440px] h-[310px] sm:h-[345px]'
            : 'w-[calc(100vw-2rem)] max-w-[320px] sm:w-[340px] h-[238px] sm:h-[252px]'
        }`}
      >
        <div className="bg-cyan-950/90 px-3 py-2 text-[11px] text-cyan-100 flex items-center justify-between border-b border-cyan-800/80">
          <span className="flex items-center gap-1.5 font-hud font-bold tracking-wider whitespace-nowrap">
            <Hand className="w-3.5 h-3.5 text-[#00f0ff] shrink-0" />
            <span>AIR GESTURE</span>
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? 'Compact gesture camera view' : 'Expand gesture camera view'}
              title={isExpanded ? 'Compact view' : 'Expand view'}
              className="p-1.5 rounded text-cyan-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onToggle}
              aria-label="Close Air Gesture"
              className="px-2 py-0.5 rounded text-red-400 hover:text-white hover:bg-red-500/20 font-bold text-sm cursor-pointer"
            >
              ×
            </button>
          </div>
        </div>

        <div className="relative flex-1 flex flex-col items-center justify-center bg-black overflow-hidden">
          {hasError ? (
            <div className="flex flex-col items-center gap-2 p-4 text-center">
              <AlertTriangle className="w-5 h-5 text-red-400" />
              <span className="text-[11px] font-bold uppercase text-red-300">{gestureStatus}</span>
              <p className="text-[11px] text-cyan-100/75 leading-snug max-w-[260px]">{errorMessage}</p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setRetryCount((c) => c + 1)}
                  className="px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400 text-cyan-200 hover:text-white text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={onToggle}
                  className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/20 text-cyan-200 hover:text-white text-[11px] cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                className="w-full h-full object-cover transform -scale-x-100 opacity-75 absolute inset-0"
                playsInline
                muted
              />
              <canvas
                ref={overlayCanvasRef}
                className="w-full h-full object-cover absolute inset-0 pointer-events-none z-10"
              />
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-2 z-20">
                <div className="flex items-center justify-between gap-2 text-[10px] bg-black/70 px-2 py-0.5 rounded border border-cyan-500/30">
                  <span className={isHandDetected ? 'text-emerald-300 font-bold' : 'text-cyan-300/80'}>
                    {isHandDetected ? 'HAND LOCKED' : 'SHOW HAND'}
                  </span>
                  <span className="text-[#00f0ff] font-bold">{lastAction}</span>
                </div>
                <div className="text-[10px] text-center text-cyan-100 bg-black/75 rounded px-2 py-1 truncate border border-cyan-800/70">
                  {gestureStatus}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Concise Gesture Key Bar */}
        <div className="px-2.5 py-1.5 bg-[#020914] border-t border-cyan-900/60 text-[10px] text-cyan-300/85 flex items-center justify-between gap-1 whitespace-nowrap overflow-x-auto scrollbar-none">
          <span>1-Finger: Move</span>
          <span aria-hidden="true" className="text-cyan-700">·</span>
          <span>Pinch: Click</span>
          <span aria-hidden="true" className="text-cyan-700">·</span>
          <span>2-Finger: Scroll</span>
          <span aria-hidden="true" className="text-cyan-700">·</span>
          <span>Fist: Pause</span>
        </div>
      </div>

      {/* Click Feedback Ripple */}
      {clickRipple && (
        <div
          key={clickRipple.id}
          style={{
            transform: `translate3d(${clickRipple.x}px, ${clickRipple.y}px, 0) translate(-50%, -50%)`,
          }}
          className="fixed top-0 left-0 w-12 h-12 rounded-full border-2 border-[#ffea00] shadow-[0_0_18px_rgba(255,234,0,0.85)] pointer-events-none z-[9998] animate-ping"
        />
      )}

      {/* Exact-Center Stark Virtual Air Cursor */}
      {!hasError && (
        <div
          ref={cursorRef}
          style={{
            transform: `translate3d(${typeof window !== 'undefined' ? window.innerWidth / 2 : 0}px, ${
              typeof window !== 'undefined' ? window.innerHeight / 2 : 0
            }px, 0) translate(-50%, -50%)`,
          }}
          className={`fixed top-0 left-0 w-9 h-9 pointer-events-none z-[9999] transition-opacity duration-150 ${
            isHandDetected ? 'opacity-100' : 'opacity-30'
          }`}
        >
          <div className="relative w-full h-full flex items-center justify-center">
            <div
              className={`absolute inset-0 rounded-full border-2 transition-transform duration-150 ${
                gestureMode === 'PINCH_CLICK'
                  ? 'border-[#ffea00] scale-75'
                  : isHoveringClickable
                  ? 'border-[#00f0ff] scale-110'
                  : 'border-cyan-400/70 scale-95'
              }`}
            />
            <div
              className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center transition-transform duration-100 ${cursorColorClass}`}
            >
              <div className="w-1 h-1 rounded-full bg-white" />
            </div>
            <div className="absolute top-6 left-6 bg-[#020914]/95 border border-cyan-500/70 text-cyan-200 font-mono-tech text-[9px] px-1.5 py-0.5 rounded shadow-md whitespace-nowrap">
              {isHoveringClickable && gestureMode === 'POINTER' ? 'TARGET · PINCH' : lastAction}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
