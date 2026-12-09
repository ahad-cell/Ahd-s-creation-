import React, { useState, useRef, useEffect } from 'react';
import { ChatMessage, ThemeColor } from '../types/jarvis';
import { soundFx, jarvisVoice } from '../services/soundFx';
import { speechService } from '../services/speechRecognition';
import {
  Send,
  Mic,
  MicOff,
  Volume2,
  Copy,
  Check,
  Terminal,
  Sparkles,
  Bot,
  User,
  Zap,
  CornerDownLeft,
} from 'lucide-react';

interface ConsoleTerminalProps {
  messages: ChatMessage[];
  isComputing: boolean;
  isSpeaking: boolean;
  theme: ThemeColor;
  onSendMessage: (msg: string) => void;
  voiceSynthesisEnabled: boolean;
  onUnauthorizedVoice?: (scorePct: number) => void;
  onTestAbsence?: () => void;
}

export const ConsoleTerminal: React.FC<ConsoleTerminalProps> = ({
  messages,
  isComputing,
  isSpeaking,
  theme,
  onSendMessage,
  voiceSynthesisEnabled,
  onUnauthorizedVoice,
  onTestAbsence,
}) => {
  const [inputText, setInputText] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isMicListening, setIsMicListening] = useState(false);
  const [voiceInterim, setVoiceInterim] = useState('');
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const quickPrompts = [
    { label: '📅 Dainik Timetable Planner', text: 'Mera subah se raat tak ka balanced dainik time-table schedule bana kar do' },
    { label: '💰 Monthly Budget & Bachat', text: 'Ek aam aadmi kam income mein bhi har mahine paise kaise bachaye? Practical tips do' },
    { label: '📝 Leave Application', text: 'Office/College ke liye urgent kaam ki formal leave application Hindi aur English dono mein likho' },
    { label: '🗣️ English Speaking Practice', text: 'Dainik jeevan mein roz bole jaane wale 10 sabse zaroori English sentences unke Hindi matlab ke sath sikhao' },
    { label: '🎯 Interview Self-Introduction', text: 'Job interview ke liye confident aur natural self-introduction tayyar karke do' },
    { label: '🌤️ Aaj Ka Mausam Scan', text: 'Hamari location ka current weather aur atmospheric report batao' },
    { label: '🚀 House Party Protocol', text: 'Initiate House Party Protocol immediately' },
    { label: '🛡️ Defense Shields 100%', text: 'Raise all defense shields and check status' },
  ];

  // Auto-scroll inside the console container without hijacking outer page scroll
  useEffect(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages, isComputing, voiceInterim]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isComputing) return;

    soundFx.playClick();
    const msg = inputText.trim();
    setInputText('');
    onSendMessage(msg);
  };

  const handleCopy = (id: string, text: string) => {
    soundFx.playClick();
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    });
  };

  const handleSpeak = (text: string) => {
    soundFx.playJarvisChime();
    jarvisVoice.speak(text);
  };

  // Toggle voice speech recognition input
  const handleToggleMic = () => {
    if (isMicListening) {
      soundFx.playClick();
      speechService.stopListening();
      setIsMicListening(false);
      setVoiceInterim('');
      return;
    }

    soundFx.playPowerUp();
    setIsMicListening(true);
    setVoiceInterim('');

    speechService.startListening(
      (transcript, isFinal) => {
        setVoiceInterim(transcript);
        if (isFinal && transcript.trim()) {
          setIsMicListening(false);
          setVoiceInterim('');
          onSendMessage(transcript.trim());
        }
      },
      () => {
        setIsMicListening(false);
      },
      (error) => {
        console.warn('Speech rec error:', error);
        setIsMicListening(false);
        setVoiceInterim('');
      },
      (scorePct) => {
        setIsMicListening(false);
        setVoiceInterim('');
        soundFx.playAlert();
        onUnauthorizedVoice?.(scorePct);
      }
    );
  };

  return (
    <div className="rounded-xl bg-slate-950/80 backdrop-blur-md border border-cyan-800/40 p-4 flex flex-col h-[580px] sm:h-[620px] hud-bracket relative shadow-2xl overflow-hidden">
      {/* Decorative scanline overlay */}
      <div className="absolute inset-0 hud-scanline pointer-events-none" />

      {/* Terminal Title Bar */}
      <div className="flex items-center justify-between border-b border-cyan-800/40 pb-2 mb-3 z-10">
        <div className="flex items-center gap-2">
          <Terminal className="w-4 h-4 text-cyan-400" />
          <h2 className="font-hud text-xs sm:text-sm font-bold text-white tracking-wider">
            QUANTUM CONSOLE & NEURAL LINK
          </h2>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-mono-tech text-cyan-400/80">
          {onTestAbsence && (
            <button
              type="button"
              onClick={() => {
                soundFx.playClick();
                onTestAbsence();
              }}
              title="Test JARVIS proactive long-absence check-in dialogue"
              className="px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-950/40 hover:border-cyan-400 hover:text-white text-cyan-300/75 transition-all cursor-pointer"
            >
              TEST ABSENCE
            </button>
          )}
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="hidden sm:inline">ENCRYPTED (STARK-NET)</span>
          </span>
        </div>
      </div>

      {/* Messages Feed */}
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto space-y-3.5 pr-1 font-mono-tech text-xs z-10"
      >
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';
          const isSys = msg.sender === 'system';

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} transition-all`}
            >
              <div
                className={`flex items-start gap-2 max-w-[92%] sm:max-w-[85%] ${
                  isUser ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                {/* Sender Icon */}
                <div
                  className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 border mt-0.5 ${
                    isUser
                      ? 'bg-amber-950/40 border-amber-500/60 text-amber-300'
                      : isSys
                      ? 'bg-purple-950/40 border-purple-500/60 text-purple-300'
                      : 'bg-cyan-950/60 border-cyan-500/60 text-cyan-300 shadow-[0_0_8px_rgba(6,182,212,0.4)]'
                  }`}
                >
                  {isUser ? (
                    <User className="w-3.5 h-3.5" />
                  ) : isSys ? (
                    <Zap className="w-3.5 h-3.5" />
                  ) : (
                    <Bot className="w-4 h-4" />
                  )}
                </div>

                {/* Message Bubble */}
                <div
                  className={`rounded-lg p-3 border relative group ${
                    isUser
                      ? 'bg-amber-950/20 border-amber-700/50 text-amber-100 shadow-md'
                      : isSys
                      ? 'bg-purple-950/20 border-purple-800/50 text-purple-200'
                      : 'bg-cyan-950/30 border-cyan-700/50 text-cyan-100 shadow-[0_0_15px_rgba(6,182,212,0.1)]'
                  }`}
                >
                  {/* Sender & Timestamp Bar */}
                  <div className="flex items-center justify-between gap-3 text-[10px] text-cyan-400/60 mb-1 border-b border-cyan-900/40 pb-1">
                    <span className="font-bold tracking-wider uppercase text-cyan-300">
                      {isUser ? 'SIR / BOSS' : isSys ? 'SYSTEM' : 'J.A.R.V.I.S.'}
                    </span>
                    <span>{msg.timestamp}</span>
                  </div>

                  {/* Message Body */}
                  <div className="whitespace-pre-wrap leading-relaxed text-[12px] select-text">
                    {msg.text}
                  </div>

                  {/* Verified Google Search Sources */}
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-2 pt-1.5 border-t border-cyan-900/40 flex flex-wrap items-center gap-1.5 text-[10px]">
                      <span className="text-cyan-400/70 uppercase tracking-wider">Verified Sources:</span>
                      {msg.sources.map((src, sIdx) => (
                        <a
                          key={sIdx}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-cyan-300 hover:text-white underline underline-offset-2 truncate max-w-[200px]"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  )}

                  {/* JARVIS Message Action Buttons (TTS, Copy) */}
                  {!isUser && !isSys && (
                    <div className="mt-2 pt-1 border-t border-cyan-900/40 flex items-center justify-end gap-2 text-[10px] text-cyan-400">
                      <button
                        onClick={() => handleSpeak(msg.text)}
                        className="hover:text-white flex items-center gap-1 transition-colors px-1 py-0.5 rounded hover:bg-cyan-900/30"
                        title="Speak aloud with JARVIS voice"
                      >
                        <Volume2 className="w-3 h-3" />
                        <span>REPLAY VOICE</span>
                      </button>

                      <button
                        onClick={() => handleCopy(msg.id, msg.text)}
                        className="hover:text-white flex items-center gap-1 transition-colors px-1 py-0.5 rounded hover:bg-cyan-900/30"
                        title="Copy message"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">COPIED</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>COPY</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Interim Speech Transcription when talking into mic */}
        {isMicListening && (
          <div className="flex items-start gap-2 p-3 rounded-lg bg-cyan-950/40 border border-cyan-400/80 animate-pulse text-xs text-cyan-200">
            <Mic className="w-4 h-4 text-amber-400 animate-bounce shrink-0 mt-0.5" />
            <div>
              <span className="text-[10px] text-amber-400 font-bold uppercase tracking-wider block">
                [VOICE RECOGNITION ACTIVE]
              </span>
              <span>{voiceInterim || 'Listening to your command, Sir...'}</span>
            </div>
          </div>
        )}

        {/* Computing / Thinking Indicator */}
        {isComputing && (
          <div className="flex items-center gap-2 text-cyan-400 p-2 text-xs font-mono-tech">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            <span className="animate-pulse">
              J.A.R.V.I.S. is synthesizing neural matrix and computing response...
            </span>
          </div>
        )}

      </div>

      {/* Suggested Quick Action Chips */}
      <div className="pt-2 pb-1 z-10">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-mono-tech scrollbar-none">
          <span className="text-[10px] text-cyan-400/60 uppercase shrink-0">QUICK CMDS:</span>
          {quickPrompts.map((q, i) => (
            <button
              key={i}
              onClick={() => {
                soundFx.playClick();
                onSendMessage(q.text);
              }}
              className="shrink-0 px-2.5 py-1 rounded-md bg-cyan-950/60 border border-cyan-800/60 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-900/40 hover:text-white transition-all"
            >
              {q.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input Console Bar */}
      <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-2 z-10">
        {/* Voice Mic Button */}
        <button
          type="button"
          onClick={handleToggleMic}
          className={`p-2.5 rounded-lg border transition-all flex items-center justify-center shrink-0 ${
            isMicListening
              ? 'bg-amber-500 text-black border-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.6)] animate-pulse'
              : 'bg-cyan-950/70 border-cyan-700/60 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-900/50'
          }`}
          title={isMicListening ? 'Stop Listening' : 'Speak to Jarvis (Microphone)'}
        >
          {isMicListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        {/* Text Input */}
        <div className="relative flex-1">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder={
              isMicListening
                ? 'Listening to your voice...'
                : 'Command J.A.R.V.I.S... (English / Hindi / Hinglish)'
            }
            disabled={isComputing}
            className="w-full pl-3 pr-8 py-2.5 rounded-lg bg-black/60 border border-cyan-800/70 text-cyan-100 placeholder:text-cyan-700 text-xs sm:text-sm font-mono-tech focus:outline-none focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 transition-all disabled:opacity-60"
          />
          <CornerDownLeft className="absolute right-2.5 top-3 w-3.5 h-3.5 text-cyan-700 pointer-events-none" />
        </div>

        {/* Send Button */}
        <button
          type="submit"
          disabled={!inputText.trim() || isComputing}
          className="px-4 py-2.5 rounded-lg bg-cyan-500 text-black font-hud font-bold text-xs tracking-wider border border-cyan-300 hover:bg-cyan-400 transition-all flex items-center gap-1.5 disabled:opacity-40 disabled:hover:bg-cyan-500 shadow-[0_0_10px_rgba(6,182,212,0.4)] shrink-0"
        >
          <span>SEND</span>
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
