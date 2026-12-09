/**
 * Web Speech Recognition helper for Voice Commands & Owner Voice Biometric Verification
 */

import { voiceBiometrics } from './voiceBiometrics';

type RecognitionCallback = (transcript: string, isFinal: boolean) => void;
type UnauthorizedCallback = (scorePct: number) => void;

class SpeechRecognitionService {
  private recognition: any = null;
  private isListening: boolean = false;
  private isSupported: boolean = false;
  private onResultCallback: RecognitionCallback | null = null;
  private onEndCallback: (() => void) | null = null;
  private onErrorCallback: ((err: string) => void) | null = null;
  private onUnauthorizedCallback: UnauthorizedCallback | null = null;
  private continuousMode: boolean = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const SpeechRecognition =
        (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

      if (SpeechRecognition) {
        this.isSupported = true;
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = true;
        this.recognition.maxAlternatives = 5;
        // Default to en-IN / hi-IN to recognize Indian accent, Hindi words, and English
        this.recognition.lang = 'hi-IN';

        this.recognition.onresult = (event: any) => {
          let interimTranscript = '';
          let finalTranscript = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const res = event.results[i];
            // Pick highest-confidence non-empty alternative for maximum recognition clarity
            let bestAlt = res[0];
            for (let a = 1; a < res.length; a++) {
              const cand = res[a];
              if (cand?.transcript && (cand.confidence || 0) > (bestAlt?.confidence || 0)) {
                bestAlt = cand;
              }
            }
            const chunk = String(bestAlt?.transcript || '');
            if (res.isFinal) {
              finalTranscript += chunk;
            } else {
              interimTranscript += chunk;
            }
          }

          if (finalTranscript) {
            const auth = voiceBiometrics.finishPassiveVerification();
            if (!auth.authorized) {
              this.onUnauthorizedCallback?.(auth.scorePct);
              return;
            }
          }

          if (this.onResultCallback) {
            const text = finalTranscript || interimTranscript;
            this.onResultCallback(text, Boolean(finalTranscript));
          }
        };

        this.recognition.onerror = (event: any) => {
          console.warn('Speech recognition error:', event.error);
          this.isListening = false;
          voiceBiometrics.stopPassiveCapture();
          if (this.onErrorCallback) {
            this.onErrorCallback(event.error);
          }
        };

        this.recognition.onend = () => {
          this.isListening = false;
          voiceBiometrics.stopPassiveCapture();
          if (this.onEndCallback) {
            this.onEndCallback();
          }
          // Restart if continuous wake-word mode is active
          if (this.continuousMode) {
            try {
              this.startListening(
                this.onResultCallback!,
                this.onEndCallback!,
                this.onErrorCallback!,
                this.onUnauthorizedCallback || undefined
              );
            } catch {}
          }
        };
      }
    }
  }

  public getSupported(): boolean {
    return this.isSupported;
  }

  public getIsListening(): boolean {
    return this.isListening;
  }

  public setLanguage(lang: 'en-US' | 'hi-IN' | 'en-IN' | 'ur-PK' | string) {
    if (this.recognition) {
      this.recognition.lang = lang;
    }
  }

  public startListening(
    onResult: RecognitionCallback,
    onEnd: () => void,
    onError: (err: string) => void,
    onUnauthorized?: UnauthorizedCallback
  ) {
    if (!this.isSupported || !this.recognition) {
      onError('Speech Recognition is not supported on this browser.');
      return;
    }

    if (this.isListening) {
      try {
        this.recognition.stop();
      } catch {}
    }

    this.onResultCallback = onResult;
    this.onEndCallback = onEnd;
    this.onErrorCallback = onError;
    this.onUnauthorizedCallback = onUnauthorized || null;

    if (voiceBiometrics.isEnforcing()) {
      void voiceBiometrics.startPassiveCapture();
    }

    try {
      this.recognition.start();
      this.isListening = true;
    } catch (e: any) {
      console.warn('Failed to start speech recognition:', e);
      this.isListening = false;
      voiceBiometrics.stopPassiveCapture();
    }
  }

  public stopListening() {
    this.continuousMode = false;
    voiceBiometrics.stopPassiveCapture();
    if (this.recognition && this.isListening) {
      try {
        this.recognition.stop();
      } catch {}
    }
    this.isListening = false;
  }
}

export const speechService = new SpeechRecognitionService();
