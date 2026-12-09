import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ThemeColor } from '../types/jarvis';
import { soundFx, jarvisVoice } from '../services/soundFx';
import {
  CameraOpticalStats,
  acquire4KCameraStream,
  applyCameraTorch,
  applyCameraZoom,
  triggerHardwareRefocus,
} from '../services/camera4kService';
import { CameraFacing } from '../services/jarvisAgentTools';
import {
  Camera,
  Upload,
  Eye,
  Sparkles,
  RefreshCcw,
  Volume2,
  CheckCircle2,
  SwitchCamera,
  Flashlight,
  X,
  Aperture,
  ZoomIn,
} from 'lucide-react';

interface VisualScannerProps {
  theme: ThemeColor;
  onAnalysisComplete: (resultText: string) => void;
}

export const VisualScanner: React.FC<VisualScannerProps> = ({ onAnalysisComplete }) => {
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [imageMime, setImageMime] = useState<string>('image/jpeg');
  const [promptText, setPromptText] = useState(
    'Analyze this image and explain what you see in character as JARVIS.'
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<string | null>(null);

  // Built-in Live 4K UHD 60fps Camera Viewfinder state
  const [liveCameraOpen, setLiveCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('environment');
  const [opticalStats, setOpticalStats] = useState<CameraOpticalStats | null>(null);
  const [zoomValue, setZoomValue] = useState<number>(1);
  const [torchOn, setTorchOn] = useState(false);
  const [focusRipple, setFocusRipple] = useState<{ x: number; y: number; id: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const liveVideoRef = useRef<HTMLVideoElement>(null);
  const liveStreamRef = useRef<MediaStream | null>(null);

  const stopLiveCamera = useCallback(() => {
    if (liveStreamRef.current) {
      liveStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      liveStreamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setLiveCameraOpen(false);
    setCameraLoading(false);
    setTorchOn(false);
    setOpticalStats(null);
  }, []);

  const startLiveCamera = useCallback(
    async (facing: CameraFacing = 'environment') => {
      setCameraLoading(true);
      setCameraError(null);
      setTorchOn(false);

      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        liveStreamRef.current = null;
      }

      try {
        const { stream, stats } = await acquire4KCameraStream(facing);
        liveStreamRef.current = stream;
        setCameraFacing(stats.facing);
        setOpticalStats(stats);
        setZoomValue(stats.currentZoom);
        setLiveCameraOpen(true);
        setCameraLoading(false);
        soundFx.playConfirm();
      } catch (err: any) {
        setCameraLoading(false);
        setLiveCameraOpen(false);
        const msg =
          err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
            ? 'Camera permission denied. Please allow camera access in browser settings.'
            : err?.name === 'NotFoundError'
            ? 'No camera device detected.'
            : err?.message || 'Unable to start 4K camera.';
        setCameraError(msg);
        soundFx.playAlert();
      }
    },
    []
  );

  // Attach live stream cleanly whenever viewfinder opens or switches lens
  useEffect(() => {
    const videoEl = liveVideoRef.current;
    const stream = liveStreamRef.current;
    if (liveCameraOpen && videoEl && stream) {
      if (videoEl.srcObject !== stream) {
        videoEl.srcObject = stream;
      }
      videoEl.play().catch(() => {});
    }
  }, [liveCameraOpen, opticalStats]);

  // Release camera tracks on unmount
  useEffect(() => {
    return () => {
      if (liveStreamRef.current) {
        liveStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
        liveStreamRef.current = null;
      }
    };
  }, []);

  const handleCapture4KFrame = () => {
    const video = liveVideoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return;
    }

    soundFx.playConfirm();

    // Capture full crisp sensor resolution (up to 3840px wide, high-quality JPEG 0.94)
    const maxEdge = 3840;
    const scale = video.videoWidth > maxEdge ? maxEdge / video.videoWidth : 1;
    const targetW = Math.round(video.videoWidth * scale);
    const targetH = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (cameraFacing === 'user') {
      ctx.translate(targetW, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, targetW, targetH);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
    setSelectedImage(dataUrl);
    setImageMime('image/jpeg');
    setAnalysisResult(null);
    stopLiveCamera();
  };

  const handleTapViewfinderFocus = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const id = Date.now();
    setFocusRipple({ x, y, id });
    window.setTimeout(() => {
      setFocusRipple((curr) => (curr?.id === id ? null : curr));
    }, 650);

    const track = liveStreamRef.current?.getVideoTracks?.()[0];
    void triggerHardwareRefocus(track);
  };

  const handleZoomChange = (nextZoom: number) => {
    setZoomValue(nextZoom);
    const track = liveStreamRef.current?.getVideoTracks?.()[0];
    void applyCameraZoom(track, nextZoom);
  };

  const handleToggleTorch = async () => {
    const track = liveStreamRef.current?.getVideoTracks?.()[0];
    if (!track) return;
    const next = !torchOn;
    const ok = await applyCameraTorch(track, next);
    if (ok) setTorchOn(next);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    soundFx.playClick();
    stopLiveCamera();
    setImageMime(file.type || 'image/jpeg');

    const reader = new FileReader();
    reader.onload = () => {
      setSelectedImage(reader.result as string);
      setAnalysisResult(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRunVisionScan = async () => {
    if (!selectedImage || isAnalyzing) return;

    soundFx.playPowerUp();
    setIsAnalyzing(true);
    setAnalysisResult(null);

    try {
      const res = await fetch('/api/jarvis/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: selectedImage,
          mimeType: imageMime,
          prompt: promptText.trim() || 'Analyze this image in character as JARVIS.',
        }),
      });

      const data = await res.json();
      const result = data.analysis || 'Optical scan completed successfully, Sir.';

      setAnalysisResult(result);
      soundFx.playConfirm();
      onAnalysisComplete(`[OPTICAL VISUAL SCAN]\n${result}`);
      jarvisVoice.speak(result);
    } catch (error) {
      console.error('Vision analysis error:', error);
      const errText = 'Sir, optical neural vision encountered interference. Please try again.';
      setAnalysisResult(errText);
      soundFx.playAlert();
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="rounded-xl bg-slate-950/70 backdrop-blur-md p-4 flex flex-col gap-3 hud-bracket hud-border relative overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2">
        <div className="flex items-center gap-2">
          <Eye className="w-4 h-4 text-cyan-400 animate-pulse" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider">
            STARK OPTICAL VISUAL INTELLIGENCE
          </h2>
        </div>
        <span className="text-[10px] font-mono-tech text-cyan-400 px-2 py-0.5 rounded bg-cyan-950/60 border border-cyan-800">
          {opticalStats ? `${opticalStats.tierLabel} · ${opticalStats.frameRate}FPS` : '4K UHD VISION'}
        </span>
      </div>

      <p className="text-[11px] font-mono-tech text-cyan-300/80 leading-relaxed">
        Sir, live 4K smooth camera viewfinder ya image upload ke zariye kisi bhi document, object, ya surroundings ko crystal-clear optical scan karwa sakte hain.
      </p>

      {/* Hidden file upload input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* Action Buttons: 4K Live Camera / Upload */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={cameraLoading}
          onClick={() => {
            soundFx.playClick();
            if (liveCameraOpen) {
              stopLiveCamera();
            } else {
              void startLiveCamera(cameraFacing);
            }
          }}
          className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-mono-tech transition-all shadow-md cursor-pointer disabled:opacity-50 ${
            liveCameraOpen
              ? 'bg-cyan-500/20 border-cyan-400 text-white shadow-[0_0_16px_rgba(0,240,255,0.3)]'
              : 'bg-cyan-950/60 border-cyan-700/60 hover:border-cyan-400 text-cyan-200 hover:bg-cyan-900/40'
          }`}
        >
          <Camera className="w-4 h-4 text-cyan-400" />
          <span>
            {cameraLoading
              ? 'STARTING 4K...'
              : liveCameraOpen
              ? 'CLOSE 4K CAMERA'
              : '4K LIVE CAMERA'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundFx.playClick();
            fileInputRef.current?.click();
          }}
          className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-cyan-950/60 border border-cyan-700/60 hover:border-cyan-400 text-cyan-200 text-xs font-mono-tech transition-all hover:bg-cyan-900/40 shadow-md cursor-pointer"
        >
          <Upload className="w-4 h-4 text-cyan-400" />
          <span>UPLOAD IMAGE</span>
        </button>
      </div>

      {cameraError && (
        <div className="px-3 py-2 rounded-lg bg-red-950/50 border border-red-500/50 text-red-200 font-mono-tech text-[11px]">
          {cameraError}
        </div>
      )}

      {/* Smooth Crystal-Clear 4K UHD Live Viewfinder */}
      {liveCameraOpen && (
        <div className="flex flex-col gap-2.5 p-2.5 rounded-xl bg-black/80 border border-cyan-500/50 shadow-[0_0_24px_rgba(0,240,255,0.18)]">
          <div
            onClick={handleTapViewfinderFocus}
            title="Tap anywhere to autofocus"
            className="relative aspect-video w-full rounded-lg overflow-hidden bg-black border border-cyan-400/40 cursor-crosshair"
          >
            <video
              ref={liveVideoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover transform-gpu will-change-transform ${
                cameraFacing === 'user' ? 'scale-x-[-1]' : ''
              }`}
              style={{ filter: 'contrast(1.04) saturate(1.06)' }}
            />

            {/* Minimal Crisp Corner Brackets (unobstructed lens clarity) */}
            <span className="pointer-events-none absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-[#00f0ff]" />
            <span className="pointer-events-none absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-[#00f0ff]" />
            <span className="pointer-events-none absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-[#00f0ff]" />
            <span className="pointer-events-none absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-[#00f0ff]" />

            {focusRipple && (
              <div
                aria-hidden="true"
                style={{ left: `${focusRipple.x}%`, top: `${focusRipple.y}%` }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-2 border-[#00f0ff] shadow-[0_0_12px_#00f0ff] animate-ping"
              />
            )}

            {/* Top Optical Telemetry Pill */}
            <div className="pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded bg-black/70 border border-cyan-400/45 font-mono-tech text-[10px] text-[#00f0ff] tracking-wider whitespace-nowrap">
              {opticalStats
                ? `${opticalStats.tierLabel} · ${opticalStats.width}×${opticalStats.height} · ${opticalStats.frameRate}FPS`
                : '4K UHD · AUTOFOCUS'}
            </div>
          </div>

          {/* Hardware Zoom Slider (shown automatically when camera supports optical/digital zoom) */}
          {opticalStats?.supportsZoom && (
            <div className="flex items-center gap-2 px-1">
              <ZoomIn className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <input
                type="range"
                min={opticalStats.zoomMin}
                max={opticalStats.zoomMax}
                step={opticalStats.zoomStep}
                value={zoomValue}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                className="flex-1 accent-cyan-400 cursor-pointer"
              />
              <span className="font-mono-tech text-[10px] text-cyan-300 w-10 text-right tabular-nums">
                {zoomValue.toFixed(1)}×
              </span>
            </div>
          )}

          {/* Viewfinder Controls */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  void startLiveCamera(cameraFacing === 'environment' ? 'user' : 'environment')
                }
                className="px-2.5 py-1.5 rounded-lg bg-cyan-950/70 border border-cyan-500/45 hover:border-cyan-300 text-cyan-200 hover:text-white text-[11px] font-mono-tech flex items-center gap-1.5 cursor-pointer"
              >
                <SwitchCamera className="w-3.5 h-3.5 text-cyan-400" />
                <span>{cameraFacing === 'environment' ? 'BACK' : 'FRONT'}</span>
              </button>

              {opticalStats?.supportsTorch && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono-tech flex items-center gap-1 cursor-pointer ${
                    torchOn
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-cyan-950/70 border-cyan-500/45 text-cyan-200 hover:text-white'
                  }`}
                >
                  <Flashlight className="w-3.5 h-3.5" />
                  <span>{torchOn ? 'ON' : 'FLASH'}</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={stopLiveCamera}
                className="px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-500/50 text-red-200 hover:text-white text-[11px] font-mono-tech flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>CLOSE</span>
              </button>

              <button
                type="button"
                onClick={handleCapture4KFrame}
                className="px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-black font-hud font-bold text-xs tracking-wider flex items-center gap-1.5 shadow-[0_0_16px_rgba(0,240,255,0.55)] cursor-pointer"
              >
                <Aperture className="w-3.5 h-3.5" />
                <span>CAPTURE 4K</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Selected Image Preview */}
      {selectedImage && (
        <div className="flex flex-col gap-2.5 p-3 rounded-lg bg-black/60 border border-cyan-800/60">
          <div className="relative w-full h-52 rounded-lg overflow-hidden border border-cyan-700/50 bg-black flex items-center justify-center">
            <img
              src={selectedImage}
              alt="Optical Preview"
              className="max-h-full max-w-full object-contain"
            />
            <div className="absolute inset-0 border border-cyan-400/30 pointer-events-none hud-bracket" />
          </div>

          <input
            type="text"
            placeholder="Ask Jarvis about this image (e.g. Isme kya likha hai?)..."
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            className="w-full px-3 py-1.5 rounded bg-cyan-950/30 border border-cyan-800 text-cyan-100 text-xs font-mono-tech placeholder:text-cyan-700 focus:outline-none focus:border-cyan-400"
          />

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                setSelectedImage(null);
                setAnalysisResult(null);
              }}
              className="px-3 py-1.5 rounded text-xs font-mono-tech text-gray-400 hover:text-red-400 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <RefreshCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleRunVisionScan}
              disabled={isAnalyzing}
              className="px-4 py-1.5 rounded bg-cyan-500 text-black font-hud font-bold text-xs tracking-wider hover:bg-cyan-400 transition-all flex items-center gap-1.5 disabled:opacity-50 shadow-[0_0_12px_rgba(6,182,212,0.5)] cursor-pointer"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>{isAnalyzing ? 'SCANNING OPTICAL...' : 'RUN VISION SCAN'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Analysis Result Output */}
      {analysisResult && (
        <div className="p-3 rounded-lg bg-cyan-950/40 border border-cyan-500/60 font-mono-tech text-xs text-cyan-100 flex flex-col gap-2 shadow-xl">
          <div className="flex items-center justify-between text-[10px] text-cyan-400 border-b border-cyan-900/60 pb-1">
            <span className="flex items-center gap-1 font-bold uppercase">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> OPTICAL SCAN RESULT
            </span>
            <button
              type="button"
              onClick={() => {
                soundFx.playJarvisChime();
                jarvisVoice.speak(analysisResult);
              }}
              className="hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <Volume2 className="w-3 h-3" /> Replay Voice
            </button>
          </div>
          <div className="whitespace-pre-wrap leading-relaxed text-[12px]">{analysisResult}</div>
        </div>
      )}
    </div>
  );
};
