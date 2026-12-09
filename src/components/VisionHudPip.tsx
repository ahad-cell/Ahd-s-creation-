import React, { useEffect, useRef, useState } from 'react';
import { Flashlight, GripHorizontal, Maximize2, Minimize2, SwitchCamera, X } from 'lucide-react';
import { CameraFacing } from '../services/jarvisAgentTools';
import {
  CameraOpticalStats,
  applyCameraTorch,
  triggerHardwareRefocus,
} from '../services/camera4kService';

interface VisionHudPipProps {
  stream: MediaStream | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  stageRef: React.RefObject<HTMLDivElement | null>;
  cameraFacing: CameraFacing;
  opticalStats?: CameraOpticalStats | null;
  isStreamingToGemini: boolean;
  onSwitchCamera: () => void;
  onClose: () => void;
}

export const VisionHudPip: React.FC<VisionHudPipProps> = ({
  stream,
  videoRef,
  stageRef,
  cameraFacing,
  opticalStats,
  isStreamingToGemini,
  onSwitchCamera,
  onClose,
}) => {
  const pipRef = useRef<HTMLDivElement | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [focusRipple, setFocusRipple] = useState<{ x: number; y: number; id: number } | null>(null);

  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    baseX: number;
    baseY: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  // Attach MediaStream to the live preview video element smoothly
  useEffect(() => {
    setTorchOn(false);
    const videoEl = videoRef.current;
    if (!videoEl) return;
    if (videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
    }
    if (stream) {
      videoEl.play().catch(() => {});
    }
  }, [stream, videoRef]);

  // Reset drag offset when expanding so it stays cleanly centered inside the stage
  useEffect(() => {
    if (isExpanded) {
      setOffset({ x: 0, y: 0 });
    }
  }, [isExpanded]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isExpanded) return;
    const stageEl = stageRef.current;
    const pipEl = pipRef.current;
    if (!stageEl || !pipEl) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const stageRect = stageEl.getBoundingClientRect();
    const pipRect = pipEl.getBoundingClientRect();

    // Base docked position is top-right (top: 12px, right: 12px)
    const maxLeftTravel = Math.max(0, stageRect.width - pipRect.width - 24);
    const maxDownTravel = Math.max(0, stageRect.height - pipRect.height - 24);

    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseX: offset.x,
      baseY: offset.y,
      minX: -maxLeftTravel,
      maxX: 0,
      minY: 0,
      maxY: maxDownTravel,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragOriginRef.current;
    if (!drag) return;

    const rawX = drag.baseX + (e.clientX - drag.startX);
    const rawY = drag.baseY + (e.clientY - drag.startY);

    const clampedX = Math.max(drag.minX, Math.min(drag.maxX, rawX));
    const clampedY = Math.max(drag.minY, Math.min(drag.maxY, rawY));
    setOffset({ x: clampedX, y: clampedY });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOriginRef.current) return;
    dragOriginRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
  };

  const handleTapFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const rippleId = Date.now();
    setFocusRipple({ x, y, id: rippleId });
    window.setTimeout(() => {
      setFocusRipple((curr) => (curr?.id === rippleId ? null : curr));
    }, 650);

    const track = stream?.getVideoTracks?.()[0];
    void triggerHardwareRefocus(track);
  };

  const handleToggleTorch = async () => {
    const track = stream?.getVideoTracks?.()[0];
    if (!track) return;
    const next = !torchOn;
    const ok = await applyCameraTorch(track, next);
    if (ok) {
      setTorchOn(next);
    }
  };

  const qualityBadge = opticalStats
    ? `${opticalStats.tierLabel} · ${opticalStats.frameRate}FPS`
    : '4K UHD · SMOOTH';

  return (
    <div
      ref={pipRef}
      style={
        isExpanded
          ? undefined
          : { transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }
      }
      className={`absolute z-20 rounded-xl bg-[#020914]/95 border border-[#00f0ff]/75 shadow-[0_0_28px_rgba(0,240,255,0.34)] overflow-hidden select-none will-change-transform transition-[width,inset] duration-200 ${
        isExpanded
          ? 'inset-2.5 sm:inset-3 flex flex-col'
          : 'top-3 right-3 w-[178px] sm:w-[236px]'
      } ${isDragging ? 'cursor-grabbing ring-1 ring-[#00f0ff]' : ''}`}
    >
      {/* Crisp Cyan Stark HUD Corner Brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-[#00f0ff] shadow-[0_0_8px_#00f0ff] z-30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-[#00f0ff] shadow-[0_0_8px_#00f0ff] z-30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-[#00f0ff] shadow-[0_0_8px_#00f0ff] z-30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-[#00f0ff] shadow-[0_0_8px_#00f0ff] z-30"
      />

      {/* Draggable Stark HUD Header Bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => setOffset({ x: 0, y: 0 })}
        title={isExpanded ? '4K UHD Live Vision' : 'Drag to move · Double-click to dock top-right'}
        className={`relative z-20 px-2 py-1 bg-[#020914]/92 border-b border-[#00f0ff]/35 flex items-center justify-between gap-1 shrink-0 ${
          isExpanded ? '' : 'cursor-grab active:cursor-grabbing touch-none'
        }`}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              isStreamingToGemini
                ? 'bg-[#00f0ff] shadow-[0_0_6px_#00f0ff] animate-pulse'
                : 'bg-emerald-400'
            }`}
          />
          <span className="font-mono-tech text-[9px] sm:text-[10px] font-bold tracking-[0.12em] text-[#00f0ff] whitespace-nowrap truncate">
            {qualityBadge}
          </span>
        </div>

        <div
          className="flex items-center gap-0.5 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {!isExpanded && (
            <GripHorizontal className="w-3 h-3 text-[#00f0ff]/55 mr-0.5 hidden sm:block" />
          )}
          {opticalStats?.supportsTorch && (
            <button
              type="button"
              onClick={() => void handleToggleTorch()}
              aria-label="Toggle camera flash"
              title="Toggle Flashlight"
              className={`p-1 rounded transition-colors cursor-pointer ${
                torchOn
                  ? 'text-amber-300 bg-amber-400/20'
                  : 'text-[#00f0ff]/80 hover:text-white hover:bg-[#00f0ff]/20'
              }`}
            >
              <Flashlight className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((prev) => !prev)}
            aria-label={isExpanded ? 'Compact vision preview' : 'Expand 4K vision preview'}
            title={isExpanded ? 'Compact View' : 'Expand 4K View'}
            className="p-1 rounded text-[#00f0ff]/80 hover:text-white hover:bg-[#00f0ff]/20 transition-colors cursor-pointer"
          >
            {isExpanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onSwitchCamera}
            aria-label="Switch camera lens"
            title="Switch Front / Back Camera"
            className="p-1 rounded text-[#00f0ff]/80 hover:text-white hover:bg-[#00f0ff]/20 transition-colors cursor-pointer"
          >
            <SwitchCamera className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Turn off live vision"
            title="Turn Off Vision"
            className="p-1 rounded text-[#00f0ff]/80 hover:text-white hover:bg-red-500/30 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Crystal-Clear Unobstructed 16:9 4K Video Viewport (Tap anywhere to refocus) */}
      <div
        onClick={handleTapFocus}
        title="Tap to lock autofocus"
        className={`relative w-full bg-black overflow-hidden cursor-crosshair ${
          isExpanded ? 'flex-1 min-h-0' : 'aspect-video'
        }`}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover transform-gpu will-change-transform ${
            cameraFacing === 'user' ? 'scale-x-[-1]' : ''
          }`}
          style={{
            filter: 'contrast(1.04) saturate(1.06)',
          }}
        />

        {/* Tap-to-Focus Optical Reticle Ring */}
        {focusRipple && (
          <div
            aria-hidden="true"
            style={{ left: `${focusRipple.x}%`, top: `${focusRipple.y}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full border-2 border-[#00f0ff] shadow-[0_0_12px_#00f0ff] animate-ping z-20"
          />
        )}

        {/* Minimal Bottom Readout Scrim (does not block camera clarity) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 px-2 py-1 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex items-center justify-between text-[9px] font-mono-tech text-cyan-100/95 tabular-nums">
          <span>
            {cameraFacing === 'environment' ? 'BACK' : 'FRONT'}
            {opticalStats ? ` · ${opticalStats.width}×${opticalStats.height}` : ''}
          </span>
          <span className="text-[#00f0ff] font-bold">
            {isStreamingToGemini ? 'AI VISION LIVE' : 'CLEAR PREVIEW'}
          </span>
        </div>
      </div>
    </div>
  );
};
