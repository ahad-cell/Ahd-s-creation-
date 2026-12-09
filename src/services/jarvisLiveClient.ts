import {
  VoiceFrameFeatures,
  extractVoiceFramesFromBuffer,
  voiceBiometrics,
} from './voiceBiometrics';
import { jarvisMemoryVault } from './jarvisMemoryVault';

export type LivePersona = 'jarvis' | 'friday';
export type LiveVoiceName = 'Fenrir' | 'Charon' | 'Puck' | 'Kore' | 'Aoede' | 'Zephyr';

export interface VoiceOption {
  id: string;
  label: string;
  shortName: string;
  persona: LivePersona;
  voiceName: LiveVoiceName;
  gender: 'Male' | 'Female';
  tone: string;
}

export const VOICE_OPTIONS: VoiceOption[] = [
  {
    id: 'jarvis-fenrir',
    label: 'Male (JARVIS) — Fenrir',
    shortName: 'JARVIS',
    persona: 'jarvis',
    voiceName: 'Fenrir',
    gender: 'Male',
    tone: 'Deep, calm male voice',
  },
  {
    id: 'jarvis-charon',
    label: 'Male (JARVIS) — Charon',
    shortName: 'JARVIS',
    persona: 'jarvis',
    voiceName: 'Charon',
    gender: 'Male',
    tone: 'Steady, resonant male voice',
  },
  {
    id: 'jarvis-puck',
    label: 'Male (JARVIS) — Puck',
    shortName: 'JARVIS',
    persona: 'jarvis',
    voiceName: 'Puck',
    gender: 'Male',
    tone: 'Warm, lively male voice',
  },
  {
    id: 'friday-kore',
    label: 'Female (FRIDAY) — Kore',
    shortName: 'FRIDAY',
    persona: 'friday',
    voiceName: 'Kore',
    gender: 'Female',
    tone: 'Crisp, clear natural female voice',
  },
  {
    id: 'friday-aoede',
    label: 'Female (FRIDAY) — Aoede',
    shortName: 'FRIDAY',
    persona: 'friday',
    voiceName: 'Aoede',
    gender: 'Female',
    tone: 'Warm, poised female voice',
  },
  {
    id: 'friday-zephyr',
    label: 'Female (FRIDAY) — Zephyr',
    shortName: 'FRIDAY',
    persona: 'friday',
    voiceName: 'Zephyr',
    gender: 'Female',
    tone: 'Bright, expressive female voice',
  },
];

export function findVoiceOptionById(id: string | null | undefined): VoiceOption {
  if (!id) return VOICE_OPTIONS[0];
  return VOICE_OPTIONS.find((v) => v.id === id) || VOICE_OPTIONS[0];
}

export function resolveVoiceOption(
  persona: LivePersona,
  preferredVoiceName?: string
): VoiceOption {
  if (preferredVoiceName) {
    const lower = preferredVoiceName.trim().toLowerCase();
    const byName = VOICE_OPTIONS.find((v) => v.voiceName.toLowerCase() === lower);
    if (byName && byName.persona === persona) {
      return byName;
    }
  }
  return VOICE_OPTIONS.find((v) => v.persona === persona) || VOICE_OPTIONS[0];
}

export type LiveConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface LiveAudioLevels {
  aiLevel: number;
  userLevel: number;
  userTimeDomain: Uint8Array;
  aiTimeDomain: Uint8Array;
}

export interface LiveToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LiveVoiceAuthStatus {
  authorized: boolean;
  scorePct: number;
  enforcing: boolean;
}

export interface JarvisLiveCallbacks {
  onStateChange: (state: LiveConnectionState) => void;
  onSpeakingChange: (isAiSpeaking: boolean) => void;
  onUserVoiceActivity: (isUserSpeaking: boolean) => void;
  onVoiceAuthStatus?: (status: LiveVoiceAuthStatus) => void;
  onInterrupted: () => void;
  onTurnComplete?: () => void;
  onTranscript: (role: 'user' | 'assistant', text: string) => void;
  onToolCall?: (call: LiveToolCall) => void | Promise<Record<string, unknown>>;
  onError: (message: string) => void;
}

const TARGET_INPUT_SAMPLE_RATE = 16000;
const MODEL_OUTPUT_SAMPLE_RATE = 24000;

function downsampleTo16k(buffer: Float32Array, inputSampleRate: number): Int16Array {
  if (inputSampleRate === TARGET_INPUT_SAMPLE_RATE) {
    const out = new Int16Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      const s = Math.max(-1, Math.min(1, buffer[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }

  const ratio = inputSampleRate / TARGET_INPUT_SAMPLE_RATE;
  const newLength = Math.max(1, Math.floor(buffer.length / ratio));
  const result = new Int16Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const nextIdx = Math.min(idx + 1, buffer.length - 1);
    const sample = buffer[idx] * (1 - frac) + buffer[nextIdx] * frac;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  return result;
}

function int16ToBase64(pcm16: Int16Array): string {
  const bytes = new Uint8Array(pcm16.buffer, pcm16.byteOffset, pcm16.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  const sampleCount = Math.floor(byteLength / 2);
  const float32 = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    float32[i] = int16 / 32768.0;
  }
  return float32;
}

export class JarvisLiveClient {
  private ws: WebSocket | null = null;
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;
  private inputAnalyser: AnalyserNode | null = null;
  private outputAnalyser: AnalyserNode | null = null;
  private outputGainNode: GainNode | null = null;

  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private isMuted = false;
  private isAiSpeaking = false;
  private isUserSpeaking = false;
  private pingTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private userSilenceTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private contextRefreshTimer: number | null = null;
  private sessionId = 0;

  // Seamless auto-reconnect & 8-turn lightweight buffer management
  private activeVoiceOption: VoiceOption | null = null;
  private intentionalDisconnect = false;
  private reconnectAttempts = 0;
  private turnsInCurrentSession = 0;
  private pendingContextRefresh = false;
  private silentReconnectActive = false;

  private inputFreqBins = new Uint8Array(128);
  private outputFreqBins = new Uint8Array(128);
  private userTimeDomain = new Uint8Array(128);
  private aiTimeDomain = new Uint8Array(128);
  private callbacks: JarvisLiveCallbacks;

  // Owner Voice Biometric Gate state (blocks non-owner speakers before audio reaches Gemini Live)
  private gateState: 'idle' | 'verifying' | 'authorized' | 'blocked' = 'idle';
  private pendingAudioQueue: string[] = [];
  private segmentFrames: VoiceFrameFeatures[] = [];
  private blockedRetryFrames: VoiceFrameFeatures[] = [];
  private lastSpeechAtMs = 0;
  private midSpeechMismatchStreak = 0;
  private lastAuthNotifyAtMs = 0;
  private silentBase64Cache = int16ToBase64(new Int16Array(2048));

  constructor(callbacks: JarvisLiveCallbacks) {
    this.callbacks = callbacks;
    this.userTimeDomain.fill(128);
    this.aiTimeDomain.fill(128);
  }

  public isSilentReconnect(): boolean {
    return this.silentReconnectActive;
  }

  private clearReconnectTimers() {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.contextRefreshTimer !== null) {
      window.clearTimeout(this.contextRefreshTimer);
      this.contextRefreshTimer = null;
    }
  }

  private scheduleSeamlessReconnect(delayMs = 1100): boolean {
    if (this.intentionalDisconnect || !this.activeVoiceOption) {
      return false;
    }
    if (this.reconnectAttempts >= 6) {
      return false;
    }
    this.clearReconnectTimers();
    this.reconnectAttempts += 1;
    this.silentReconnectActive = true;
    const preservedVoice = this.activeVoiceOption;
    this.callbacks.onStateChange('reconnecting');

    // Clamp reconnect delay so recovery begins within 1.5s while preserving exact voice
    const safeDelay = Math.min(1400, Math.max(450, delayMs));
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.intentionalDisconnect) return;
      void this.connectInternal(preservedVoice, true);
    }, safeDelay);
    return true;
  }

  private resetVoiceGate() {
    this.gateState = 'idle';
    this.pendingAudioQueue = [];
    this.segmentFrames = [];
    this.blockedRetryFrames = [];
    this.midSpeechMismatchStreak = 0;
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
    if (muted && this.isUserSpeaking) {
      this.isUserSpeaking = false;
      this.callbacks.onUserVoiceActivity(false);
    }
  }

  public resumeAudioContexts(): void {
    if (this.inputAudioCtx && this.inputAudioCtx.state === 'suspended') {
      this.inputAudioCtx.resume().catch(() => {});
    }
    if (this.outputAudioCtx && this.outputAudioCtx.state === 'suspended') {
      this.outputAudioCtx.resume().catch(() => {});
    }
  }

  public async connect(voiceOption: VoiceOption): Promise<void> {
    this.reconnectAttempts = 0;
    this.silentReconnectActive = false;
    await this.connectInternal(voiceOption, false);
  }

  private async connectInternal(voiceOption: VoiceOption, isAutoReconnect: boolean): Promise<void> {
    this.clearReconnectTimers();
    this.sessionId++;
    this.cleanupAll();

    this.intentionalDisconnect = false;
    this.activeVoiceOption = voiceOption;
    this.silentReconnectActive = isAutoReconnect;
    this.turnsInCurrentSession = 0;
    this.pendingContextRefresh = false;

    const currentSession = ++this.sessionId;
    this.callbacks.onStateChange(isAutoReconnect ? 'reconnecting' : 'connecting');

    let hadTerminalErrorInSession = false;

    // 12-second connection watchdog so nothing can ever hang in 'connecting' / 'reconnecting'
    this.connectTimeoutTimer = window.setTimeout(() => {
      if (currentSession !== this.sessionId) return;
      this.cleanupAll();
      if (this.scheduleSeamlessReconnect(1100)) {
        return;
      }
      hadTerminalErrorInSession = true;
      this.callbacks.onError('Live connection timed out. Tap INITIALIZE or the 3D hologram face to retry.');
      this.callbacks.onStateChange('error');
    }, 12000);

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }

      // Create AudioContexts (fallback to hardware sampleRate if custom sampleRate is rejected on mobile)
      let inputCtx: AudioContext;
      try {
        inputCtx = new AudioCtx({ sampleRate: TARGET_INPUT_SAMPLE_RATE });
      } catch {
        inputCtx = new AudioCtx();
      }
      let outputCtx: AudioContext;
      try {
        outputCtx = new AudioCtx({ sampleRate: MODEL_OUTPUT_SAMPLE_RATE });
      } catch {
        outputCtx = new AudioCtx();
      }
      this.inputAudioCtx = inputCtx;
      this.outputAudioCtx = outputCtx;

      // CRITICAL: Never 'await' AudioContext.resume()! In Chromium/mobile browsers, calling resume()
      // inside a timer or wake-word callback returns a pending Promise that hangs forever until a tap.
      if (inputCtx.state === 'suspended') {
        inputCtx.resume().catch(() => {});
      }
      if (outputCtx.state === 'suspended') {
        outputCtx.resume().catch(() => {});
      }

      const unlockContextsOnGesture = () => {
        this.resumeAudioContexts();
      };
      window.addEventListener('pointerdown', unlockContextsOnGesture, { once: true, passive: true });
      window.addEventListener('keydown', unlockContextsOnGesture, { once: true, passive: true });

      // Output audio graph with AnalyserNode for real-time 3D face lip-sync & cyan glow
      const outGain = outputCtx.createGain();
      outGain.gain.value = 1.0;
      const outAnalyser = outputCtx.createAnalyser();
      outAnalyser.fftSize = 256;
      outAnalyser.smoothingTimeConstant = 0.72;
      outGain.connect(outAnalyser);
      outAnalyser.connect(outputCtx.destination);
      this.outputGainNode = outGain;
      this.outputAnalyser = outAnalyser;
      this.outputFreqBins = new Uint8Array(outAnalyser.frequencyBinCount);
      this.aiTimeDomain = new Uint8Array(outAnalyser.frequencyBinCount);

      // Preload Permanent Memory Vault context (current time + all coreFacts + last 20 archived entries)
      const memoryContextPromise = jarvisMemoryVault
        .buildStartupMemoryContext()
        .catch(() => '');

      // Open WebSocket to server Gemini Live API bridge IMMEDIATELY in parallel with mic acquisition
      const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${wsProtocol}//${window.location.host}/ws/jarvis-live?voice=${encodeURIComponent(
        voiceOption.voiceName
      )}&persona=${encodeURIComponent(voiceOption.persona)}`;

      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        if (currentSession !== this.sessionId) return;
        // Inject Permanent Memory Vault context right into Gemini Live systemInstruction
        void memoryContextPromise.then((memoryContext) => {
          if (currentSession === this.sessionId && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'init', memoryContext }));
          }
        });
        this.pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      ws.onmessage = (event) => {
        if (currentSession !== this.sessionId) return;
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            if (this.connectTimeoutTimer !== null) {
              window.clearTimeout(this.connectTimeoutTimer);
              this.connectTimeoutTimer = null;
            }
            this.reconnectAttempts = 0;
            this.resumeAudioContexts();
            this.callbacks.onStateChange('connected');
            // Clear silent-reconnect flag right after notifying listeners
            this.silentReconnectActive = false;
          } else if (msg.type === 'audio' && typeof msg.data === 'string') {
            this.scheduleAudioChunk(msg.data);
          } else if (msg.type === 'interrupted') {
            this.interruptPlayback();
            this.callbacks.onInterrupted();
          } else if (msg.type === 'turn_complete') {
            this.resumeAudioContexts();
            this.turnsInCurrentSession += 1;
            this.callbacks.onTurnComplete?.();
            // Keep active Live context lightweight (max 8 turns) — seamlessly refresh once JARVIS finishes speaking
            if (this.turnsInCurrentSession >= 8 && !this.pendingContextRefresh) {
              this.pendingContextRefresh = true;
              if (this.activeSources.size === 0 && !this.isUserSpeaking) {
                this.contextRefreshTimer = window.setTimeout(() => {
                  if (currentSession === this.sessionId && !this.intentionalDisconnect && !this.isUserSpeaking) {
                    this.cleanupAll();
                    this.scheduleSeamlessReconnect(550);
                  }
                }, 450);
              }
            }
          } else if (msg.type === 'input_transcript' && msg.text) {
            this.callbacks.onTranscript('user', msg.text);
          } else if (msg.type === 'output_transcript' && msg.text) {
            this.callbacks.onTranscript('assistant', msg.text);
          } else if (msg.type === 'tool_call' && msg.name) {
            const call: LiveToolCall = {
              id: String(msg.id || `call-${Date.now()}`),
              name: String(msg.name),
              args: msg.args && typeof msg.args === 'object' ? msg.args : {},
            };
            if (this.callbacks.onToolCall) {
              Promise.resolve(this.callbacks.onToolCall(call))
                .then((result) => {
                  this.sendToolResponse(call.id, call.name, result || { status: 'executed' });
                })
                .catch((err) => {
                  this.sendToolResponse(call.id, call.name, {
                    status: 'error',
                    message: err?.message || 'Tool execution failed',
                  });
                });
            } else {
              this.sendToolResponse(call.id, call.name, { status: 'acknowledged' });
            }
          } else if (msg.type === 'error') {
            if (this.connectTimeoutTimer !== null) {
              window.clearTimeout(this.connectTimeoutTimer);
              this.connectTimeoutTimer = null;
            }
            const errText = String(msg.message || 'Live audio stream error.');
            const isNonRecoverable = /API key is not configured/i.test(errText);
            if (!isNonRecoverable && this.scheduleSeamlessReconnect(1150)) {
              this.cleanupAll();
              return;
            }
            hadTerminalErrorInSession = true;
            this.callbacks.onError(errText);
            this.callbacks.onStateChange('error');
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onerror = () => {
        if (currentSession !== this.sessionId) return;
        if (this.connectTimeoutTimer !== null) {
          window.clearTimeout(this.connectTimeoutTimer);
          this.connectTimeoutTimer = null;
        }
        // Let onclose trigger seamless auto-reconnect; only emit terminal error if retries exhausted
        if (this.intentionalDisconnect || this.reconnectAttempts >= 6) {
          hadTerminalErrorInSession = true;
          this.callbacks.onError('Could not connect to JARVIS Live WebSocket.');
          this.callbacks.onStateChange('error');
        }
      };

      ws.onclose = () => {
        if (currentSession !== this.sessionId) return;
        this.cleanupAudioOnly();
        if (!this.intentionalDisconnect && !hadTerminalErrorInSession) {
          if (this.scheduleSeamlessReconnect(1050)) {
            return;
          }
          this.callbacks.onError('Live voice link paused after multiple reconnect attempts. Tap the 3D hologram to resume.');
          this.callbacks.onStateChange('error');
          return;
        }
        if (!hadTerminalErrorInSession) {
          this.callbacks.onStateChange('disconnected');
        }
      };

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access requires a secure HTTPS browser context.');
      }

      const getMicWithTimeout = (constraints: MediaStreamConstraints, timeoutMs: number): Promise<MediaStream> =>
        new Promise((resolve, reject) => {
          const timer = window.setTimeout(() => {
            reject(new Error('Microphone hardware busy or timed out.'));
          }, timeoutMs);
          navigator.mediaDevices
            .getUserMedia(constraints)
            .then((s) => {
              window.clearTimeout(timer);
              resolve(s);
            })
            .catch((e) => {
              window.clearTimeout(timer);
              reject(e);
            });
        });

      // Resilient mic acquisition: handles Android/iOS brief hardware lock when switching from WakeWordListener
      let stream: MediaStream | null = null;
      let lastMicErr: any = null;
      const constraintAttempts: MediaStreamConstraints[] = [
        {
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
          video: false,
        },
        { audio: true, video: false },
        { audio: true, video: false },
      ];

      for (let attemptIdx = 0; attemptIdx < constraintAttempts.length; attemptIdx++) {
        try {
          stream = await getMicWithTimeout(constraintAttempts[attemptIdx], 5000);
          break;
        } catch (micErr: any) {
          lastMicErr = micErr;
          if (micErr?.name === 'NotAllowedError' || micErr?.name === 'PermissionDeniedError') {
            throw micErr;
          }
          await new Promise((r) => window.setTimeout(r, 200));
        }
      }

      if (!stream) {
        throw lastMicErr || new Error('Could not open microphone stream.');
      }

      if (currentSession !== this.sessionId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.mediaStream = stream;
      this.resumeAudioContexts();

      // Input audio graph (Mic -> 85Hz HighPass Rumble Filter -> AnalyserNode -> ScriptProcessor -> Silent Gain -> Destination)
      const micSource = inputCtx.createMediaStreamSource(stream);
      const highpass = inputCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 85;
      highpass.Q.value = 0.707;

      const inAnalyser = inputCtx.createAnalyser();
      inAnalyser.fftSize = 256;
      inAnalyser.smoothingTimeConstant = 0.75;

      const processor = inputCtx.createScriptProcessor(2048, 1, 1);
      const silentGain = inputCtx.createGain();
      silentGain.gain.value = 0;

      micSource.connect(highpass);
      highpass.connect(inAnalyser);
      inAnalyser.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(inputCtx.destination);

      this.micSource = micSource;
      this.inputAnalyser = inAnalyser;
      this.processorNode = processor;
      this.silentGainNode = silentGain;
      this.inputFreqBins = new Uint8Array(inAnalyser.frequencyBinCount);
      this.userTimeDomain = new Uint8Array(inAnalyser.frequencyBinCount);

      // Continuous full-duplex 16kHz PCM mic streaming with Owner Voice Biometric Gating
      processor.onaudioprocess = (audioEvent) => {
        if (currentSession !== this.sessionId) return;
        if (this.isMuted || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
          return;
        }

        const inputData = audioEvent.inputBuffer.getChannelData(0);

        let sumSq = 0;
        for (let i = 0; i < inputData.length; i++) {
          sumSq += inputData[i] * inputData[i];
        }
        const rms = Math.sqrt(sumSq / inputData.length);
        const pcm16 = downsampleTo16k(inputData, inputCtx.sampleRate);
        const base64 = int16ToBase64(pcm16);

        const markUserSpeaking = () => {
          if (!this.isUserSpeaking) {
            this.isUserSpeaking = true;
            this.callbacks.onUserVoiceActivity(true);
          }
          if (this.userSilenceTimer !== null) {
            window.clearTimeout(this.userSilenceTimer);
          }
          this.userSilenceTimer = window.setTimeout(() => {
            this.isUserSpeaking = false;
            this.callbacks.onUserVoiceActivity(false);
          }, 350);
        };

        // Fast path: Voice Biometric Lock not active — stream directly
        if (!voiceBiometrics.isEnforcing()) {
          if (this.gateState !== 'idle') {
            this.resetVoiceGate();
          }
          if (rms > 0.024) {
            markUserSpeaking();
          }
          this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
          return;
        }

        // Enforcing Owner-Only Voice Lock (MAX POWER 70%-100% Match Engine)
        const now = performance.now();
        const isSpeech = rms > 0.017;

        if (isSpeech) {
          this.lastSpeechAtMs = now;
          const extracted = extractVoiceFramesFromBuffer(inputData, inputCtx.sampleRate, 0.013);

          if (this.gateState === 'idle') {
            this.gateState = 'verifying';
            this.pendingAudioQueue = [];
            this.segmentFrames = [];
            this.blockedRetryFrames = [];
            this.midSpeechMismatchStreak = 0;
          }

          if (this.gateState === 'verifying') {
            this.pendingAudioQueue.push(base64);
            if (this.pendingAudioQueue.length > 6) {
              this.pendingAudioQueue.shift();
            }
            if (extracted.length > 0) {
              this.segmentFrames.push(...extracted);
            }

            // Gather ~3-5 voiced frames (~250-380ms) so actual vocal formants & pitch are verified accurately
            if (
              this.segmentFrames.length >= 4 ||
              (this.pendingAudioQueue.length >= 4 && this.segmentFrames.length >= 2)
            ) {
              const verification = voiceBiometrics.verifyFrames(this.segmentFrames);
              if (verification.authorized) {
                this.gateState = 'authorized';
                this.midSpeechMismatchStreak = 0;
                // Flush full pre-roll so not a single syllable of owner's command is lost
                for (const queued of this.pendingAudioQueue) {
                  this.ws.send(JSON.stringify({ type: 'audio', data: queued }));
                }
                this.pendingAudioQueue = [];
                markUserSpeaking();
                this.lastAuthNotifyAtMs = now;
                this.callbacks.onVoiceAuthStatus?.({
                  authorized: true,
                  scorePct: verification.scorePct,
                  enforcing: true,
                });
              } else {
                this.gateState = 'blocked';
                this.pendingAudioQueue = [];
                this.blockedRetryFrames = [];
                // Transmit silence so unauthorized voice never triggers or interrupts JARVIS
                this.ws.send(JSON.stringify({ type: 'audio', data: this.silentBase64Cache }));
                if (now - this.lastAuthNotifyAtMs > 800) {
                  this.lastAuthNotifyAtMs = now;
                  this.callbacks.onVoiceAuthStatus?.({
                    authorized: false,
                    scorePct: verification.scorePct,
                    enforcing: true,
                  });
                }
              }
            } else {
              // Hold audio briefly while collecting owner biometric frames
              this.ws.send(JSON.stringify({ type: 'audio', data: this.silentBase64Cache }));
            }
            return;
          }

          if (this.gateState === 'authorized') {
            // Generous continuous check so owner's natural tone shifts never cut off, while intruders still get blocked
            if (extracted.length > 0) {
              const check = voiceBiometrics.verifyFrames(extracted, -0.08);
              if (!check.authorized) {
                this.midSpeechMismatchStreak++;
                if (this.midSpeechMismatchStreak >= 5) {
                  this.gateState = 'blocked';
                  this.blockedRetryFrames = [];
                  this.ws.send(JSON.stringify({ type: 'audio', data: this.silentBase64Cache }));
                  this.lastAuthNotifyAtMs = now;
                  this.callbacks.onVoiceAuthStatus?.({
                    authorized: false,
                    scorePct: check.scorePct,
                    enforcing: true,
                  });
                  return;
                }
              } else {
                this.midSpeechMismatchStreak = 0;
              }
            }
            markUserSpeaking();
            this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
            return;
          }

          // gateState === 'blocked': keep feeding silence, but allow instant unlock if owner starts speaking clearly
          if (extracted.length > 0) {
            this.blockedRetryFrames.push(...extracted);
            if (this.blockedRetryFrames.length > 8) {
              this.blockedRetryFrames.splice(0, this.blockedRetryFrames.length - 8);
            }
            if (this.blockedRetryFrames.length >= 4) {
              const retryCheck = voiceBiometrics.verifyFrames(this.blockedRetryFrames);
              if (retryCheck.authorized) {
                this.gateState = 'authorized';
                this.blockedRetryFrames = [];
                this.midSpeechMismatchStreak = 0;
                markUserSpeaking();
                this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
                this.lastAuthNotifyAtMs = now;
                this.callbacks.onVoiceAuthStatus?.({
                  authorized: true,
                  scorePct: retryCheck.scorePct,
                  enforcing: true,
                });
                return;
              }
            }
          }
          this.ws.send(JSON.stringify({ type: 'audio', data: this.silentBase64Cache }));
          return;
        }

        // Silence frame
        if (this.gateState === 'authorized' && now - this.lastSpeechAtMs < 750) {
          // Send trailing quiet audio so Gemini receives clean end-of-turn after owner speaks
          this.ws.send(JSON.stringify({ type: 'audio', data: base64 }));
          return;
        }

        if (this.gateState !== 'idle' && now - this.lastSpeechAtMs >= 750) {
          this.resetVoiceGate();
        }
        this.ws.send(JSON.stringify({ type: 'audio', data: this.silentBase64Cache }));
      };
    } catch (err: any) {
      if (currentSession !== this.sessionId) return;
      let friendly = err?.message || 'Unable to initialize microphone or live audio.';
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        friendly = 'Microphone permission denied. Please allow microphone access and tap INITIALIZE JARVIS again.';
      } else if (err?.name === 'NotFoundError') {
        friendly = 'No microphone detected on this device.';
      }
      this.cleanupAll();
      this.callbacks.onError(friendly);
      this.callbacks.onStateChange('error');
    }
  }

  public sendTextMessage(text: string) {
    if (!text.trim() || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'text', text: text.trim() }));
  }

  public sendVideoFrame(base64Jpeg: string, mimeType = 'image/jpeg'): boolean {
    if (!base64Jpeg || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(
      JSON.stringify({
        type: 'video',
        data: base64Jpeg,
        mimeType,
      })
    );
    return true;
  }

  public sendToolResponse(id: string, name: string, response: Record<string, unknown>) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(
      JSON.stringify({
        type: 'tool_response',
        id,
        name,
        response,
      })
    );
  }

  private scheduleAudioChunk(base64Pcm: string) {
    const ctx = this.outputAudioCtx;
    const outGain = this.outputGainNode;
    if (!ctx || !outGain) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const float32 = base64Pcm24kToFloat32(base64Pcm);
    if (float32.length === 0) return;

    const audioBuffer = ctx.createBuffer(1, float32.length, MODEL_OUTPUT_SAMPLE_RATE);
    audioBuffer.copyToChannel(float32, 0);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outGain);

    const now = ctx.currentTime;
    const startTime = Math.max(now + 0.015, this.nextStartTime);
    source.start(startTime);
    this.nextStartTime = startTime + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.isAiSpeaking) {
      this.isAiSpeaking = true;
      this.callbacks.onSpeakingChange(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && this.isAiSpeaking) {
        this.isAiSpeaking = false;
        this.callbacks.onSpeakingChange(false);
        // If 8-turn lightweight buffer rollover was waiting for JARVIS to finish speaking, run it smoothly now
        if (this.pendingContextRefresh && !this.intentionalDisconnect && !this.isUserSpeaking) {
          this.pendingContextRefresh = false;
          this.contextRefreshTimer = window.setTimeout(() => {
            if (!this.intentionalDisconnect && !this.isUserSpeaking && this.activeSources.size === 0) {
              this.cleanupAll();
              this.scheduleSeamlessReconnect(550);
            }
          }, 400);
        }
      }
    };
  }

  public interruptPlayback() {
    this.activeSources.forEach((src) => {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {}
    });
    this.activeSources.clear();
    this.nextStartTime = 0;

    if (this.isAiSpeaking) {
      this.isAiSpeaking = false;
      this.callbacks.onSpeakingChange(false);
    }
  }

  public getAudioLevels(): LiveAudioLevels {
    let aiLevel = 0;
    let userLevel = 0;

    if (this.outputAnalyser && this.activeSources.size > 0) {
      this.outputAnalyser.getByteFrequencyData(this.outputFreqBins);
      this.outputAnalyser.getByteTimeDomainData(this.aiTimeDomain);
      let sum = 0;
      const speechBins = Math.min(48, this.outputFreqBins.length);
      for (let i = 0; i < speechBins; i++) {
        sum += this.outputFreqBins[i];
      }
      aiLevel = Math.min(1, sum / (speechBins * 90));
    } else {
      this.aiTimeDomain.fill(128);
    }

    if (this.inputAnalyser && !this.isMuted) {
      this.inputAnalyser.getByteFrequencyData(this.inputFreqBins);
      this.inputAnalyser.getByteTimeDomainData(this.userTimeDomain);
      let sum = 0;
      const speechBins = Math.min(48, this.inputFreqBins.length);
      for (let i = 0; i < speechBins; i++) {
        sum += this.inputFreqBins[i];
      }
      userLevel = Math.min(1, sum / (speechBins * 105));
    } else {
      this.userTimeDomain.fill(128);
    }

    return {
      aiLevel,
      userLevel,
      userTimeDomain: this.userTimeDomain,
      aiTimeDomain: this.aiTimeDomain,
    };
  }

  private cleanupAudioOnly() {
    this.interruptPlayback();

    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.connectTimeoutTimer !== null) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.userSilenceTimer !== null) {
      window.clearTimeout(this.userSilenceTimer);
      this.userSilenceTimer = null;
    }

    if (this.processorNode) {
      try {
        this.processorNode.onaudioprocess = null;
        this.processorNode.disconnect();
      } catch {}
      this.processorNode = null;
    }
    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch {}
      this.micSource = null;
    }
    if (this.silentGainNode) {
      try {
        this.silentGainNode.disconnect();
      } catch {}
      this.silentGainNode = null;
    }
    if (this.inputAnalyser) {
      try {
        this.inputAnalyser.disconnect();
      } catch {}
      this.inputAnalyser = null;
    }
    if (this.outputGainNode) {
      try {
        this.outputGainNode.disconnect();
      } catch {}
      this.outputGainNode = null;
    }
    if (this.outputAnalyser) {
      try {
        this.outputAnalyser.disconnect();
      } catch {}
      this.outputAnalyser = null;
    }
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }
    if (this.inputAudioCtx) {
      this.inputAudioCtx.close().catch(() => {});
      this.inputAudioCtx = null;
    }
    if (this.outputAudioCtx) {
      this.outputAudioCtx.close().catch(() => {});
      this.outputAudioCtx = null;
    }

    this.resetVoiceGate();
    this.isUserSpeaking = false;
    this.isAiSpeaking = false;
    this.callbacks.onSpeakingChange(false);
    this.callbacks.onUserVoiceActivity(false);
  }

  private cleanupAll() {
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
          this.ws.close();
        }
      } catch {}
      this.ws = null;
    }
    this.cleanupAudioOnly();
  }

  public disconnect(notify = true) {
    this.intentionalDisconnect = true;
    this.silentReconnectActive = false;
    this.pendingContextRefresh = false;
    this.reconnectAttempts = 0;
    this.clearReconnectTimers();
    this.sessionId++;
    this.cleanupAll();
    if (notify) {
      this.callbacks.onStateChange('disconnected');
    }
  }
}
