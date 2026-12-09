import React, { useState } from 'react';
import { Download, Smartphone, X, CheckCircle2, FileCode2, Image as ImageIcon, Share2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundFx } from '../services/soundFx';

interface PWAInstallButtonProps {
  compact?: boolean;
}

const PWA_DOWNLOAD_ASSETS = [
  {
    label: 'JARVIS Logo HD (512×512 PNG)',
    fileName: 'jarvis-pwa-512x512.png',
    href: '/pwa-512x512.png',
    kind: 'image' as const,
  },
  {
    label: 'Android Maskable Icon (512×512 PNG)',
    fileName: 'jarvis-pwa-maskable-512x512.png',
    href: '/pwa-maskable-512x512.png',
    kind: 'image' as const,
  },
  {
    label: 'App Icon (192×192 PNG)',
    fileName: 'jarvis-pwa-192x192.png',
    href: '/pwa-192x192.png',
    kind: 'image' as const,
  },
  {
    label: 'iOS Apple Touch Icon (180×180 PNG)',
    fileName: 'jarvis-apple-touch-icon.png',
    href: '/apple-touch-icon.png',
    kind: 'image' as const,
  },
  {
    label: 'Vector Brand Logo (SVG)',
    fileName: 'jarvis-icon.svg',
    href: '/icon.svg',
    kind: 'image' as const,
  },
  {
    label: 'PWA Manifest (manifest.json)',
    fileName: 'manifest.json',
    href: '/manifest.json',
    kind: 'code' as const,
  },
];

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showModal, setShowModal] = useState(false);
  const [installSuccess, setInstallSuccess] = useState(false);

  // Automatically suppress when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleNativeInstall = async () => {
    soundFx.playConfirm();
    const accepted = await install();
    if (accepted) {
      setInstallSuccess(true);
      window.setTimeout(() => setShowModal(false), 1600);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          soundFx.playClick();
          setShowModal(true);
        }}
        className={
          compact
            ? 'min-h-[40px] px-3 py-2 rounded-lg border border-cyan-400/50 bg-cyan-500/15 hover:bg-cyan-400/25 text-xs font-hud tracking-wider text-cyan-200 hover:text-white flex items-center gap-1.5 transition-all shrink-0 cursor-pointer'
            : 'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-cyan-400/55 bg-cyan-500/15 hover:bg-cyan-400/25 text-cyan-200 hover:text-white font-hud text-[10px] font-bold tracking-wider transition-all cursor-pointer shrink-0'
        }
        title="Install JARVIS PWA App & Download Official Logo Pack"
      >
        <Download className={compact ? 'w-4 h-4 shrink-0' : 'w-3.5 h-3.5 shrink-0'} />
        <span className="hidden sm:inline">PWA APP</span>
      </button>

      {showModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowModal(false)}
        >
          <div
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border border-cyan-500/45 bg-[#030d1d] p-5 shadow-[0_0_45px_rgba(0,240,255,0.22)] text-cyan-50"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header with Official JARVIS Logo Preview */}
            <div className="flex items-start justify-between gap-3 border-b border-cyan-500/25 pb-4">
              <div className="flex items-center gap-3.5">
                <img
                  src="/pwa-192x192.png"
                  alt="J.A.R.V.I.S. Official App Logo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-2xl border border-cyan-400/60 bg-[#020914] object-cover shadow-[0_0_20px_rgba(0,240,255,0.35)] shrink-0"
                />
                <div>
                  <h3 className="font-hud text-sm font-bold tracking-[0.16em] text-white">
                    J.A.R.V.I.S. PWA APP
                  </h3>
                  <p className="mt-0.5 font-mono-tech text-[11px] text-cyan-300/80">
                    Standalone Mobile & Desktop App · Official Logo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Close PWA installer"
                className="rounded-lg p-1.5 text-cyan-300/70 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Install Action Section */}
            <div className="mt-4 space-y-3">
              {installSuccess ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-3.5 py-3 text-xs font-mono-tech text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span>JARVIS PWA installed on your device!</span>
                </div>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={handleNativeInstall}
                  className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl border border-cyan-400 bg-cyan-500/25 hover:bg-cyan-400 text-cyan-100 hover:text-[#020914] font-hud text-xs font-bold tracking-[0.15em] shadow-[0_0_20px_rgba(0,240,255,0.28)] transition-all cursor-pointer"
                >
                  <Smartphone className="h-4 w-4" />
                  <span>INSTALL JARVIS ON DEVICE</span>
                </button>
              ) : isIOS ? (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/35 p-3.5">
                  <div className="flex items-center gap-2 font-hud text-[11px] font-bold tracking-wider text-cyan-300">
                    <Share2 className="h-3.5 w-3.5" />
                    <span>INSTALL ON IPHONE / IPAD (SAFARI)</span>
                  </div>
                  <p className="mt-1.5 font-mono-tech text-xs leading-relaxed text-cyan-100/85">
                    1. Safari toolbar mein <strong>Share</strong> icon tap karein.
                    <br />
                    2. Neeche scroll karke <strong>Add to Home Screen</strong> tap karein — JARVIS official logo ke sath app ban jayega.
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/35 p-3.5">
                  <div className="flex items-center gap-2 font-hud text-[11px] font-bold tracking-wider text-cyan-300">
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>INSTALL ON ANDROID / CHROME / DESKTOP</span>
                  </div>
                  <p className="mt-1.5 font-mono-tech text-xs leading-relaxed text-cyan-100/85">
                    App ko apne mobile Chrome ya Edge browser mein open karein aur menu (⋮) se{' '}
                    <strong>&ldquo;Install app&rdquo;</strong> ya{' '}
                    <strong>&ldquo;Add to Home screen&rdquo;</strong> tap karein — JARVIS full-screen app aur official Arc Reactor logo ke sath install ho jayega.
                  </p>
                </div>
              )}
            </div>

            {/* Direct Download Section for PWA Files & Logos */}
            <div className="mt-4 border-t border-cyan-500/20 pt-4">
              <p className="font-hud text-[10px] font-bold tracking-[0.18em] text-cyan-400/90 uppercase">
                Download PWA Files &amp; Official Logos
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2">
                {PWA_DOWNLOAD_ASSETS.map((asset) => (
                  <a
                    key={asset.href}
                    href={asset.href}
                    download={asset.fileName}
                    onClick={() => soundFx.playClick()}
                    className="flex items-center justify-between gap-2 rounded-lg border border-cyan-500/25 bg-white/[0.03] hover:bg-cyan-500/15 hover:border-cyan-400/60 px-3 py-2 font-mono-tech text-xs text-cyan-100 transition-all"
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      {asset.kind === 'image' ? (
                        <ImageIcon className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      ) : (
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      )}
                      <span className="truncate">{asset.label}</span>
                    </span>
                    <Download className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
