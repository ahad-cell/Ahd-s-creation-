import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Maximize2,
  MessageSquareText,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Send,
  Volume2,
} from 'lucide-react';
import { ChatMessage, ThemeColor } from '../types/jarvis';
import { jarvisVoice, soundFx } from '../services/soundFx';

interface JarvisChatBoxProps {
  messages: ChatMessage[];
  isComputing: boolean;
  isListening: boolean;
  isSpeaking: boolean;
  theme: ThemeColor;
  activePersona: 'jarvis' | 'friday';
  activeVoiceName: string;
  onSendMessage: (prompt: string) => void;
  onToggleVoice: () => void;
  onClearSession: () => void;
}

export const JarvisChatBox: React.FC<JarvisChatBoxProps> = ({
  messages,
  isComputing,
  isListening,
  isSpeaking,
  theme,
  activePersona,
  activeVoiceName,
  onSendMessage,
  onToggleVoice,
  onClearSession,
}) => {
  const [commandInput, setCommandInput] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeStream, setActiveStream] = useState<{ id: string; count: number } | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string>>(new Set(messages.map((m) => m.id)));

  // Dynamically stream newly arrived Jarvis/System responses into the chat box
  useEffect(() => {
    const latest = messages[messages.length - 1];
    if (!latest) return;

    if (seenIdsRef.current.has(latest.id)) {
      return;
    }
    for (const m of messages) {
      seenIdsRef.current.add(m.id);
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (latest.sender === 'user' || prefersReducedMotion || latest.text.length <= 2) {
      setActiveStream(null);
      return;
    }

    const totalLen = latest.text.length;
    const stepSize = Math.max(2, Math.ceil(totalLen / 38));
    let current = 0;

    setActiveStream({ id: latest.id, count: 0 });

    const intervalId = window.setInterval(() => {
      current = Math.min(totalLen, current + stepSize);
      if (current >= totalLen) {
        setActiveStream(null);
        window.clearInterval(intervalId);
      } else {
        setActiveStream({ id: latest.id, count: current });
      }
    }, 16);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [messages]);

  // Keep feed scrolled to newest response without jumping the outer page viewport
  useEffect(() => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, isComputing, isListening, activeStream]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commandInput.trim();
    if (!trimmed || isComputing) return;
    soundFx.playClick();
    setCommandInput('');
    onSendMessage(trimmed);
  };

  const handleCopy = (id: string, text: string) => {
    soundFx.playClick();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedId(id);
        window.setTimeout(() => setCopiedId(null), 2000);
      });
    }
  };

  const handleSpeak = (msg: ChatMessage) => {
    soundFx.playJarvisChime();
    jarvisVoice.speak(msg.text, {
      persona: msg.persona || activePersona,
      voice: activeVoiceName,
    });
  };

  const personaTitle = activePersona === 'friday' ? 'F.R.I.D.A.Y.' : 'J.A.R.V.I.S.';
  const activityLabel = isComputing
    ? 'Processing command'
    : isListening
    ? 'Listening for voice'
    : isSpeaking
    ? 'Speaking response'
    : 'Ready';

  const containerBorder =
    theme === 'lightning_gold'
      ? 'border-[#ffea00]/75 shadow-[0_0_26px_rgba(255,234,0,0.22)]'
      : theme === 'crimson'
      ? 'border-red-500/55 shadow-[0_0_22px_rgba(239,68,68,0.18)]'
      : theme === 'emerald'
      ? 'border-emerald-400/50 shadow-[0_0_22px_rgba(16,185,129,0.16)]'
      : theme === 'amber'
      ? 'border-amber-400/55 shadow-[0_0_22px_rgba(245,158,11,0.18)]'
      : 'border-[#00f0ff]/55 shadow-[0_0_28px_rgba(0,240,255,0.2),inset_0_0_18px_rgba(0,168,255,0.08)]';

  return (
    <section
      id="jarvis-chat-box"
      role="region"
      aria-label="Jarvis Command Response Chat Box"
      className={`rounded-xl hud-glass-panel hud-energy-line border hud-bracket relative overflow-hidden transition-colors duration-300 ${containerBorder}`}
    >
      <div className="absolute inset-0 hud-holo-grid pointer-events-none opacity-30" />
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Header Bar */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-cyan-800/40">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquareText className="w-4 h-4 text-cyan-400 shrink-0" />
            <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider whitespace-nowrap hud-neon-text">
              {personaTitle} Chat Box
            </h2>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono-tech text-cyan-300/80 tabular-nums">
            <span aria-hidden="true" className="text-cyan-700">·</span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              {(isComputing || isListening || isSpeaking) && (
                <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0" />
              )}
              <span>{activityLabel}</span>
            </span>
            <span aria-hidden="true" className="text-cyan-700">·</span>
            <span className="whitespace-nowrap">
              {messages.length} {messages.length === 1 ? 'message' : 'messages'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              setExpanded((prev) => !prev);
            }}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-cyan-800/60 bg-black/50 hover:bg-cyan-950/50 hover:border-cyan-400/70 text-xs font-mono-tech text-cyan-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            aria-expanded={expanded}
            aria-controls="jarvis-response-feed"
          >
            {expanded ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                <span>Compact</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                <span>Expand</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.playClick();
              onClearSession();
            }}
            disabled={messages.length <= 1 && !isComputing}
            className="min-h-[36px] px-3 py-1.5 rounded-lg border border-cyan-800/60 bg-black/50 hover:bg-cyan-950/50 hover:border-cyan-400/70 text-xs font-mono-tech text-cyan-200 hover:text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      {/* Live Dynamic Command & Response Feed */}
      <div
        id="jarvis-response-feed"
        ref={feedRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        className={`relative z-10 overflow-y-auto px-4 py-3 space-y-3 font-mono-tech transition-[max-height] duration-200 ${
          expanded ? 'max-h-[430px] min-h-[260px]' : 'max-h-[225px] min-h-[148px]'
        }`}
      >
        {messages.length === 0 ? (
          <div className="py-8 text-center text-xs text-cyan-300/70">
            Speak or type a command below. {personaTitle} responses will appear here live.
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.sender === 'user';
            const isSystem = msg.sender === 'system';
            const revealedCount =
              activeStream && activeStream.id === msg.id
                ? activeStream.count
                : msg.text.length;
            const visibleText = msg.text.slice(0, revealedCount);
            const isStreamingText = revealedCount < msg.text.length;
            const senderLabel = isUser
              ? 'You'
              : isSystem
              ? 'System'
              : msg.persona === 'friday'
              ? 'F.R.I.D.A.Y.'
              : 'J.A.R.V.I.S.';

            return (
              <article
                key={msg.id}
                data-sender={msg.sender}
                className={`flex flex-col gap-1.5 pb-3 border-b border-cyan-900/35 last:border-b-0 last:pb-0 ${
                  isUser ? 'items-end' : 'items-start'
                }`}
              >
                {/* Clean unboxed metadata row */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-cyan-400/75 tabular-nums">
                  <span className="font-semibold text-white">{senderLabel}</span>
                  <span aria-hidden="true" className="text-cyan-700">·</span>
                  <span>{msg.timestamp}</span>
                  {msg.commandLabel && (
                    <>
                      <span aria-hidden="true" className="text-cyan-700">·</span>
                      <span className="text-cyan-300">{msg.commandLabel}</span>
                    </>
                  )}
                  {msg.status === 'error' && (
                    <>
                      <span aria-hidden="true" className="text-cyan-700">·</span>
                      <span className="text-red-400">Connection error</span>
                    </>
                  )}
                </div>

                {/* Message text surface */}
                <div
                  className={`max-w-[92%] sm:max-w-[84%] rounded-lg px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed border ${
                    isUser
                      ? 'bg-cyan-500/15 border-cyan-400/45 text-white'
                      : isSystem
                      ? 'bg-cyan-950/35 border-cyan-700/45 text-cyan-200'
                      : 'bg-black/55 border-cyan-800/55 text-cyan-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words select-text">
                    {visibleText}
                    {isStreamingText && (
                      <span
                        aria-hidden="true"
                        className="inline-block w-1.5 h-3.5 ml-0.5 align-middle bg-cyan-400 animate-pulse"
                      />
                    )}
                  </p>

                  {msg.sources && msg.sources.length > 0 && !isStreamingText && (
                    <div className="mt-2 pt-2 border-t border-cyan-900/40 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]">
                      <span className="text-cyan-400/75">Sources:</span>
                      {msg.sources.map((src, idx) => (
                        <a
                          key={`${msg.id}-src-${idx}`}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-300 hover:text-white underline underline-offset-2 truncate max-w-[220px]"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  )}

                  {!isUser && !isStreamingText && (
                    <div className="mt-2 pt-1.5 border-t border-cyan-900/35 flex items-center justify-end gap-3 text-[11px] text-cyan-300/80">
                      <button
                        type="button"
                        onClick={() => handleSpeak(msg)}
                        className="hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded px-1"
                      >
                        <Volume2 className="w-3 h-3 shrink-0" />
                        <span>Speak</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded px-1"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                            <span className="text-emerald-400">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3 shrink-0" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })
        )}

        {/* Live Listening Indicator */}
        {isListening && (
          <div className="flex items-center gap-2 py-1 text-xs text-cyan-300">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse shrink-0" />
            <span>Listening for your voice command...</span>
          </div>
        )}

        {/* Live Command Processing Indicator */}
        {isComputing && (
          <div className="flex items-center gap-2 py-1 text-xs text-cyan-300">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping shrink-0" />
            <span>{personaTitle} is processing your command...</span>
          </div>
        )}
      </div>

      {/* Dedicated Command Input Bar */}
      <form
        id="jarvis-chat-form"
        onSubmit={handleSubmit}
        className="relative z-10 flex items-center gap-2 px-4 py-3 border-t border-cyan-800/40 bg-black/45"
      >
        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={isListening ? 'Stop voice listening' : 'Start voice command'}
          className={`min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
            isListening
              ? 'bg-cyan-500 text-black border-cyan-300'
              : 'bg-black/60 border-cyan-800/70 text-cyan-300 hover:border-cyan-400 hover:text-white'
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <input
          id="jarvis-command-input"
          type="text"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          disabled={isComputing}
          placeholder={
            isListening
              ? 'Listening to your command...'
              : `Type a command for ${personaTitle}...`
          }
          className="flex-1 min-h-[40px] px-3.5 rounded-lg bg-black/60 border border-cyan-800/70 text-white placeholder:text-cyan-400/50 text-xs sm:text-sm font-mono-tech focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 disabled:opacity-55 transition-colors"
        />

        <button
          type="submit"
          disabled={!commandInput.trim() || isComputing}
          className="min-h-[40px] px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-hud font-bold text-xs tracking-wider inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
        >
          <span>Send</span>
          <Send className="w-3.5 h-3.5 shrink-0" />
        </button>
      </form>
    </section>
  );
};
