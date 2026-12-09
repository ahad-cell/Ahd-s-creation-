import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-[90] flex items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-950/90 px-3 py-1.5 font-mono-tech text-xs font-medium text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.3)] backdrop-blur-md">
      <WifiOff className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
      <span>Offline Mode — Cached HUD & Memory Vault active</span>
    </div>
  );
};
