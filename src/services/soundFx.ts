/**
 * Web Audio API based Sci-Fi SFX generator and Gemini AI Neural Speech Synthesis
 */

class SoundFxService {
  private ctx: AudioContext | null = null;
  private isMuted: boolean = false;

  private initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean) {
    this.isMuted = muted;
  }

  public getMuted(): boolean {
    return this.isMuted;
  }

  // Soft high-tech click
  public playClick() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(1400, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(600, this.ctx.currentTime + 0.04);

      gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.04);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.05);
    } catch {}
  }

  // JARVIS activation resonant two-tone chime
  public playJarvisChime() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;

      const now = this.ctx.currentTime;
      [
        { freq: 587.33, start: 0, dur: 0.12 }, // D5
        { freq: 880, start: 0.09, dur: 0.25 }, // A5
        { freq: 1174.66, start: 0.18, dur: 0.35 }, // D6
      ].forEach(({ freq, start, dur }) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + start);

        gain.gain.setValueAtTime(0.08, now + start);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + start);
        osc.stop(now + start + dur);
      });
    } catch {}
  }

  // Confirmation beep
  public playConfirm() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(987.77, now);
      osc.frequency.setValueAtTime(1318.51, now + 0.08);

      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.2);
    } catch {}
  }

  // Alert/Protocol warning pulse
  public playAlert() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.25);

      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.3);
    } catch {}
  }

  // Arc Reactor power up sweep
  public playPowerUp() {
    if (this.isMuted) return;
    try {
      this.initContext();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.4);

      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.5);
    } catch {}
  }
}

export const soundFx = new SoundFxService();

// High-Fidelity Multi-Language Native Gemini Speech Engine (ZERO robotic browser TTS fallback)
export class JarvisSpeechService {
  private activeAudio: HTMLAudioElement | null = null;
  private activeBufferSource: AudioBufferSourceNode | null = null;
  private speechAudioCtx: AudioContext | null = null;
  private isSpeaking: boolean = false;
  private onStateChangeListeners: Array<(isSpeaking: boolean) => void> = [];
  private abortController: AbortController | null = null;
  private activePersona: 'jarvis' | 'friday' = 'jarvis';
  private activeVoiceName: string = 'Fenrir';
  private serverTtsCooldownUntil: number = 0;

  constructor() {
    if (typeof window !== 'undefined') {
      const unlockHandler = () => {
        this.ensureSpeechAudioContext();
      };
      window.addEventListener('pointerdown', unlockHandler, { passive: true });
      window.addEventListener('keydown', unlockHandler, { passive: true });
    }
  }

  public resetCooldownAndUnlock(): void {
    this.serverTtsCooldownUntil = 0;
    this.ensureSpeechAudioContext();
  }

  private ensureSpeechAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.speechAudioCtx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (AudioCtx) {
        try {
          this.speechAudioCtx = new AudioCtx();
        } catch {}
      }
    }
    if (this.speechAudioCtx && this.speechAudioCtx.state === 'suspended') {
      this.speechAudioCtx.resume().catch(() => {});
    }
    return this.speechAudioCtx;
  }

  private async playBase64ViaWebAudio(base64Audio: string): Promise<boolean> {
    try {
      const ctx = this.ensureSpeechAudioContext();
      if (!ctx) return false;
      if (ctx.state === 'suspended') {
        await ctx.resume().catch(() => {});
      }
      const binary = atob(base64Audio);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      let audioBuffer: AudioBuffer | null = null;
      try {
        audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
      } catch {
        // Direct 24kHz 16-bit mono PCM / WAV parser fallback
        const offset =
          bytes.length > 44 &&
          bytes[0] === 0x52 && // 'R'
          bytes[1] === 0x49 && // 'I'
          bytes[2] === 0x46 && // 'F'
          bytes[3] === 0x46 // 'F'
            ? 44
            : 0;
        const sampleCount = Math.floor((bytes.length - offset) / 2);
        if (sampleCount > 0) {
          audioBuffer = ctx.createBuffer(1, sampleCount, 24000);
          const channelData = audioBuffer.getChannelData(0);
          const view = new DataView(bytes.buffer, bytes.byteOffset + offset, sampleCount * 2);
          for (let i = 0; i < sampleCount; i++) {
            channelData[i] = view.getInt16(i * 2, true) / 32768;
          }
        }
      }

      if (!audioBuffer) return false;

      const source = ctx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(ctx.destination);
      this.activeBufferSource = source;
      source.onended = () => {
        if (this.activeBufferSource === source) {
          this.activeBufferSource = null;
          this.notify(false);
        }
      };
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  public setPersonaVoice(persona: 'jarvis' | 'friday', voiceName?: string) {
    this.activePersona = persona;
    this.activeVoiceName = voiceName || (persona === 'friday' ? 'Kore' : 'Fenrir');
  }

  public getPersonaVoice(): { persona: 'jarvis' | 'friday'; voiceName: string } {
    return { persona: this.activePersona, voiceName: this.activeVoiceName };
  }

  public subscribe(listener: (isSpeaking: boolean) => void) {
    this.onStateChangeListeners.push(listener);
    return () => {
      this.onStateChangeListeners = this.onStateChangeListeners.filter((l) => l !== listener);
    };
  }

  private notify(speaking: boolean) {
    this.isSpeaking = speaking;
    this.onStateChangeListeners.forEach((l) => l(speaking));
  }

  /**
   * Native Gemini Neural Voice Engine ONLY:
   * Uses Gemini Neural Audio (`/api/jarvis/speak`) played through unlocked Web Audio API / HTMLAudioElement.
   * Browser robotic TTS is strictly banned and never invoked.
   */
  public async speak(text: string, options: { voice?: string; persona?: 'jarvis' | 'friday' } = {}) {
    const cleanText = text
      .replace(/[*#_`~>[\]]/g, '')
      .replace(/https?:\/\/\S+/g, '')
      .replace(/\[.*?\]/g, '')
      .trim();

    if (!cleanText) return;

    const targetPersona = options.persona || this.activePersona;
    const targetVoice =
      options.voice ||
      (options.persona ? (options.persona === 'friday' ? 'Kore' : 'Fenrir') : this.activeVoiceName);

    this.stop();
    this.ensureSpeechAudioContext();

    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;

    if (Date.now() < this.serverTtsCooldownUntil) {
      this.notify(false);
      return;
    }

    this.notify(true);

    // Up to 2 clean attempts for native Gemini audio — never fall back to robotic browser voice
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch('/api/jarvis/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanText,
            voice: targetVoice,
            persona: targetPersona,
          }),
          signal: controller.signal,
        });

        if (res.ok) {
          const data = await res.json();
          if (data.audioBase64) {
            this.serverTtsCooldownUntil = 0;
            const playedViaCtx = await this.playBase64ViaWebAudio(data.audioBase64);
            if (playedViaCtx) {
              return;
            }

            const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
            this.activeAudio = audio;

            audio.onended = () => {
              this.notify(false);
              this.activeAudio = null;
            };

            audio.onerror = () => {
              this.notify(false);
              this.activeAudio = null;
            };

            await audio.play();
            return;
          } else if (data.quotaLimited) {
            this.serverTtsCooldownUntil = Date.now() + 2500;
            this.notify(false);
            return;
          }
        }
      } catch (e: any) {
        if (e?.name === 'AbortError') return;
        if (attempt === 0) {
          await new Promise((r) => window.setTimeout(r, 600));
        }
      }
    }

    this.notify(false);
  }

  public stop() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    if (this.activeBufferSource) {
      try {
        this.activeBufferSource.onended = null;
        this.activeBufferSource.stop();
        this.activeBufferSource.disconnect();
      } catch {}
      this.activeBufferSource = null;
    }

    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {}
      this.activeAudio = null;
    }

    this.notify(false);
  }

  public getSpeaking(): boolean {
    return this.isSpeaking;
  }
}

export const jarvisVoice = new JarvisSpeechService();
