import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { initAuth, googleSignIn, logout } from '../services/googleDriveAuth';
import { ThemeColor } from '../types/jarvis';
import { soundFx } from '../services/soundFx';
import { Layers, HardDrive, Youtube, Calendar, Mail, Github, Music, Search, FileText, Upload, LogOut, RefreshCw, CheckCircle2, Shield } from 'lucide-react';

interface ConnectedAppsHubProps {
  theme: ThemeColor;
  onAskJarvis: (prompt: string) => void;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
}

export const ConnectedAppsHub: React.FC<ConnectedAppsHubProps> = ({ theme, onAskJarvis }) => {
  const [selectedApp, setSelectedApp] = useState<'drive' | 'youtube' | 'calendar' | 'gmail' | 'github' | 'spotify'>('drive');
  const [isYoutubeConnected, setIsYoutubeConnected] = useState(false);
  const [youtubeSearch, setYoutubeSearch] = useState('');

  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth(
      (u, t) => {
        setUser(u);
        setToken(t);
        setNeedsAuth(false);
        fetchFiles(t);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    soundFx.playClick();
    setIsLoggingIn(true);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
        fetchFiles(result.accessToken);
        soundFx.playConfirm();
      }
    } catch (err: any) {
      console.error('Google sign in failed:', err);
      if (err?.code !== 'auth/popup-closed-by-user') {
        soundFx.playAlert();
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const fetchFiles = async (accessToken: string, query = '') => {
    setLoading(true);
    try {
      let url = 'https://www.googleapis.com/drive/v3/files?pageSize=25&fields=files(id,name,mimeType,webViewLink)';
      if (query) {
        url += `&q=name contains '${query}'`;
      }
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await res.json();
      if (data.files) {
        setFiles(data.files);
      }
    } catch (err) {
      console.error('Error fetching drive files:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleUploadStarkLog = async () => {
    if (!token) return;
    const confirmed = window.confirm("Are you sure you want to upload a Stark Neural Mission Log to your Google Drive?");
    if (!confirmed) return;

    soundFx.playClick();
    try {
      const metadata = {
        name: `Stark_Neural_Log_${Date.now()}.txt`,
        mimeType: 'text/plain',
      };
      const content = `J.A.R.V.I.S. Mark LXXXV Mission Log\nTimestamp: ${new Date().toISOString()}\nStatus: Secure & Operational\nAuthorized by Stark Industries.`;
      
      const form = new FormData();
      form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
      form.append('file', new Blob([content], { type: 'text/plain' }));

      const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });

      if (res.ok) {
        soundFx.playConfirm();
        alert('Stark Neural Log successfully uploaded to Google Drive!');
        fetchFiles(token, searchQuery);
      } else {
        throw new Error('Upload failed');
      }
    } catch (err) {
      console.error('Upload error:', err);
      soundFx.playAlert();
      alert('Failed to upload file to Google Drive.');
    }
  };

  return (
    <div className="w-full rounded-2xl bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 border border-cyan-500/50 p-4 sm:p-6 shadow-[0_0_40px_rgba(6,182,212,0.3)] relative overflow-hidden hud-bracket font-mono-tech text-xs">
      <div className="absolute inset-0 hud-scanline pointer-events-none opacity-40" />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between border-b border-cyan-800/60 pb-3 mb-4 z-10 relative">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-400 animate-pulse" />
          <span className="font-hud text-xs sm:text-sm font-bold text-white tracking-widest">
            STARK CONNECTED APPS HUB
          </span>
        </div>
        <div className="text-[10px] text-cyan-400 bg-cyan-950/60 px-2 py-0.5 rounded border border-cyan-800">
          {!needsAuth ? 'GOOGLE DRIVE CONNECTED' : isYoutubeConnected ? 'YOUTUBE CONNECTED' : '0 APPS CONNECTED'}
        </div>
      </div>

      {/* Integration Selector */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 mb-4 z-10 relative">
        {[
          { id: 'drive', label: 'Google Drive', icon: HardDrive, connected: !needsAuth },
          { id: 'youtube', label: 'YouTube', icon: Youtube, connected: isYoutubeConnected },
          { id: 'calendar', label: 'Google Calendar', icon: Calendar, connected: false },
          { id: 'gmail', label: 'Gmail', icon: Mail, connected: false },
          { id: 'github', label: 'GitHub', icon: Github, connected: false },
          { id: 'spotify', label: 'Spotify', icon: Music, connected: false },
        ].map((app) => {
          const Icon = app.icon;
          return (
            <button
              key={app.id}
              onClick={() => {
                soundFx.playClick();
                setSelectedApp(app.id as any);
              }}
              className={`p-2.5 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all ${
                selectedApp === app.id
                  ? 'bg-cyan-500 text-black border-cyan-400 font-bold shadow-[0_0_15px_rgba(6,182,212,0.6)]'
                  : 'bg-black/60 text-cyan-300 border-cyan-900 hover:border-cyan-500'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 ${app.id === 'youtube' && !selectedApp.includes('youtube') ? 'text-red-500' : ''}`} />
                {app.connected && (
                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-black" />
                )}
              </div>
              <span className="text-[10px] truncate">{app.label}</span>
            </button>
          );
        })}
      </div>

      {/* Selected App Content */}
      {selectedApp === 'drive' && (
        <div className="flex flex-col gap-3 z-10 relative">
          {needsAuth ? (
            <div className="p-6 bg-black/60 border border-cyan-900/80 rounded-xl flex flex-col items-center justify-center text-center gap-3">
              <HardDrive className="w-10 h-10 text-cyan-400 animate-pulse" />
              <div className="flex flex-col gap-1 max-w-sm">
                <h3 className="font-bold text-white text-sm">Google Drive Vault</h3>
                <p className="text-[11px] text-cyan-300/80">Connect Google Drive to browse, search, and manage files directly inside J.A.R.V.I.S.</p>
              </div>
              <button
                onClick={handleLogin}
                disabled={isLoggingIn}
                className="mt-2 gsi-material-button flex items-center gap-3 px-5 py-2.5 rounded-lg bg-white text-slate-900 font-medium shadow-lg hover:bg-slate-100 transition-all cursor-pointer disabled:opacity-50"
              >
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-4 h-4">
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                  </svg>
                </div>
                <span className="text-xs font-semibold">{isLoggingIn ? 'Connecting...' : 'Connect Google Drive'}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between bg-cyan-950/40 p-2.5 rounded-xl border border-cyan-900">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-white font-bold">Connected as {user?.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => token && fetchFiles(token, searchQuery)}
                    className="px-2.5 py-1 rounded bg-cyan-900/60 text-cyan-300 hover:text-white flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                  <button
                    onClick={handleUploadStarkLog}
                    className="px-2.5 py-1 rounded bg-cyan-500 text-black font-bold flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" /> Upload Log
                  </button>
                  <button
                    onClick={() => {
                      logout();
                      setNeedsAuth(true);
                    }}
                    className="px-2.5 py-1 rounded bg-red-950/60 text-red-400 hover:text-white flex items-center gap-1"
                  >
                    <LogOut className="w-3 h-3" /> Disconnect
                  </button>
                </div>
              </div>

              {/* Search */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-cyan-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && token && fetchFiles(token, searchQuery)}
                    placeholder="Search Google Drive files..."
                    className="w-full bg-black/60 border border-cyan-900 rounded-lg pl-9 pr-3 py-1.5 text-white placeholder-cyan-600 focus:border-cyan-400 focus:outline-none text-xs"
                  />
                </div>
                <button
                  onClick={() => token && fetchFiles(token, searchQuery)}
                  className="px-3 py-1.5 bg-cyan-950 border border-cyan-700 text-cyan-300 hover:text-white rounded-lg font-bold"
                >
                  Search
                </button>
              </div>

              {/* File list */}
              <div className="bg-black/60 border border-cyan-900/80 rounded-xl p-3 max-h-72 overflow-y-auto">
                {loading ? (
                  <div className="text-center py-6 text-cyan-400 animate-pulse">Syncing Google Drive files...</div>
                ) : files.length === 0 ? (
                  <div className="text-center py-6 text-cyan-500">No files found.</div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {files.map((file) => (
                      <div key={file.id} className="flex items-center justify-between bg-cyan-950/30 border border-cyan-900/60 p-2 rounded-lg">
                        <div className="flex items-center gap-2 truncate">
                          <FileText className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                          <span className="text-white truncate" title={file.name}>{file.name}</span>
                        </div>
                        {file.webViewLink && (
                          <a href={file.webViewLink} target="_blank" rel="noopener noreferrer" className="px-2 py-0.5 rounded bg-cyan-900/40 border border-cyan-700 text-[9px] text-cyan-300 hover:text-white shrink-0 ml-2">
                            Open
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedApp === 'youtube' && (
        <div className="flex flex-col gap-3 z-10 relative">
          {!isYoutubeConnected ? (
            <div className="p-6 bg-black/60 border border-cyan-900/80 rounded-xl flex flex-col items-center justify-center text-center gap-3">
              <Youtube className="w-10 h-10 text-red-500 animate-pulse" />
              <div className="flex flex-col gap-1 max-w-sm">
                <h3 className="font-bold text-white text-sm">YouTube Neural Stream Connector</h3>
                <p className="text-[11px] text-cyan-300/80">Connect YouTube to search tutorials, Iron Man archives, and media feeds directly inside J.A.R.V.I.S.</p>
              </div>
              <button
                onClick={() => {
                  soundFx.playConfirm();
                  setIsYoutubeConnected(true);
                }}
                className="mt-2 px-6 py-2.5 rounded-lg bg-red-600 text-white font-bold text-xs shadow-[0_0_15px_rgba(239,68,68,0.5)] hover:bg-red-500 transition-all cursor-pointer"
              >
                Connect YouTube Account
              </button>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between bg-cyan-950/40 p-2.5 rounded-xl border border-cyan-900">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span className="text-white font-bold">YouTube Stream Online (Stark Feed)</span>
                </div>
                <button
                  onClick={() => setIsYoutubeConnected(false)}
                  className="px-2.5 py-1 rounded bg-red-950/60 text-red-400 hover:text-white flex items-center gap-1 text-[10px]"
                >
                  <LogOut className="w-3 h-3" /> Disconnect
                </button>
              </div>

              {/* YouTube Search Form */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-red-400" />
                  <input
                    type="text"
                    value={youtubeSearch}
                    onChange={(e) => setYoutubeSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && youtubeSearch.trim()) {
                        window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(youtubeSearch)}`, '_blank');
                      }
                    }}
                    placeholder="Search YouTube tutorials, Jarvis tech videos..."
                    className="w-full bg-black/60 border border-cyan-900 rounded-lg pl-9 pr-3 py-1.5 text-white placeholder-cyan-600 focus:border-red-400 focus:outline-none text-xs"
                  />
                </div>
                <button
                  onClick={() => {
                    if (youtubeSearch.trim()) {
                      soundFx.playClick();
                      window.open(`https://www.youtube.com/results?search_query=${encodeURIComponent(youtubeSearch)}`, '_blank');
                    }
                  }}
                  className="px-4 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold"
                >
                  Search YT
                </button>
              </div>

              {/* Quick Stark Video Recommendations */}
              <div className="bg-black/60 border border-cyan-900/80 rounded-xl p-3">
                <div className="text-cyan-400 font-bold mb-2 text-[11px]">STARK ARCHIVE RECOMMENDATIONS</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { title: 'Iron Man HUD UI Design & Development', query: 'Iron Man HUD UI web development tutorial' },
                    { title: 'Advanced Gemini AI Neural Architectures', query: 'Google Gemini AI developer tutorial' },
                    { title: 'Three.js 3D Hologram Avatar Masterclass', query: 'Three.js 3D human face shader tutorial' },
                    { title: 'Stark Industries Arc Reactor Build', query: 'Iron Man Arc Reactor DIY build' },
                  ].map((vid, idx) => (
                    <a
                      key={idx}
                      href={`https://www.youtube.com/results?search_query=${encodeURIComponent(vid.query)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between bg-cyan-950/30 border border-cyan-900/60 p-2.5 rounded-lg hover:border-red-500 transition-colors group"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <Youtube className="w-4 h-4 text-red-500 shrink-0 group-hover:scale-110 transition-transform" />
                        <span className="text-white truncate" title={vid.title}>{vid.title}</span>
                      </div>
                      <span className="text-[9px] text-red-400 shrink-0 ml-2">Watch →</span>
                    </a>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {selectedApp !== 'drive' && selectedApp !== 'youtube' && (
        <div className="p-8 bg-black/60 border border-cyan-900/80 rounded-xl flex flex-col items-center justify-center text-center gap-3 z-10 relative">
          <Shield className="w-10 h-10 text-cyan-400 animate-bounce" />
          <h3 className="font-bold text-white text-sm capitalize">{selectedApp} Integration Module</h3>
          <p className="text-[11px] text-cyan-300/80 max-w-sm">Secure Stark quantum handshake protocol ready. Click below to initialize secure OAuth authorization for {selectedApp}.</p>
          <button
            onClick={() => alert(`${selectedApp.toUpperCase()} integration handshake initialized, Sir!`)}
            className="mt-2 px-4 py-2 rounded-lg bg-cyan-500 text-black font-bold text-xs shadow-[0_0_12px_rgba(6,182,212,0.5)]"
          >
            Connect {selectedApp.toUpperCase()}
          </button>
        </div>
      )}
    </div>
  );
};
