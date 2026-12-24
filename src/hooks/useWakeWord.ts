import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceLanguage } from '../types/chat';
import { parseWakeWordPhrase } from '../utils/wakeWordAndContacts';

interface SpeechRecognitionResultItem {
  transcript: string;
}

interface SpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionResultItem | undefined;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResult>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

interface WakeLockSentinelLike {
  release: () => Promise<void>;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function playWakeChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.1;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.24);
    });
  } catch {
    // Ignore audio context autoplay errors
  }
}

interface UseWakeWordOptions {
  enabled: boolean;
  paused: boolean;
  language: VoiceLanguage;
  appName: string;
  onCommand: (commandText: string) => void;
  onDisableRequested?: () => void;
}

export function useWakeWord({
  enabled,
  paused,
  language,
  appName,
  onCommand,
  onDisableRequested,
}: UseWakeWordOptions) {
  const [isActiveListening, setIsActiveListening] = useState(false);
  const [isAwaitingCommand, setIsAwaitingCommand] = useState(false);
  const [lastHeard, setLastHeard] = useState('');
  const [wakeError, setWakeError] = useState<string | null>(null);
  const [isSupported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const awaitingTimerRef = useRef<number | null>(null);
  const awaitingRef = useRef(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const appNameRef = useRef(appName);
  appNameRef.current = appName;
  const onDisableRef = useRef(onDisableRequested);
  onDisableRef.current = onDisableRequested;

  const clearAwaitingState = useCallback(() => {
    awaitingRef.current = false;
    setIsAwaitingCommand(false);
    if (awaitingTimerRef.current !== null) {
      window.clearTimeout(awaitingTimerRef.current);
      awaitingTimerRef.current = null;
    }
  }, []);

  const enterAwaitingState = useCallback(() => {
    clearAwaitingState();
    awaitingRef.current = true;
    setIsAwaitingCommand(true);
    playWakeChime();
    awaitingTimerRef.current = window.setTimeout(() => {
      awaitingRef.current = false;
      setIsAwaitingCommand(false);
      awaitingTimerRef.current = null;
    }, 9000);
  }, [clearAwaitingState]);

  // Keep screen awake while Hands-Free "Mr Solanki" Wake Word mode is active
  useEffect(() => {
    let cancelled = false;
    const requestWakeLock = async () => {
      if (!enabled) return;
      const nav = navigator as unknown as {
        wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock) return;
      try {
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
        } else {
          wakeLockRef.current = sentinel;
        }
      } catch {
        // Wake Lock may be unavailable in background or unsupported browsers
      }
    };

    if (enabled) {
      void requestWakeLock();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && enabled) {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [enabled]);

  // Manage continuous speech recognition loop
  useEffect(() => {
    const shouldRun = enabled && !paused;
    const Ctor = getSpeechRecognitionCtor();

    const stopNow = () => {
      if (restartTimerRef.current !== null) {
        window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.abort();
        } catch {
          // Ignore abort errors
        }
        recognitionRef.current = null;
      }
      setIsActiveListening(false);
    };

    if (!shouldRun) {
      stopNow();
      if (!enabled) {
        clearAwaitingState();
        setLastHeard('');
      }
      return;
    }

    if (!Ctor) {
      setWakeError(
        'Continuous wake word needs Chrome, Edge, or Android browser speech recognition.'
      );
      return;
    }

    let disposed = false;
    let consecutiveErrors = 0;

    const startLoop = () => {
      if (disposed) return;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.onerror = null;
          recognitionRef.current.onresult = null;
          recognitionRef.current.abort();
        } catch {
          // Ignore stale abort errors
        }
        recognitionRef.current = null;
      }
      try {
        const rec = new Ctor();
        recognitionRef.current = rec;
        rec.lang = language === 'en-US' ? 'en-IN' : language;
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 3;

        rec.onstart = () => {
          if (!disposed) {
            setWakeError(null);
            setIsActiveListening(true);
          }
        };

        rec.onresult = (event) => {
          if (disposed) return;
          consecutiveErrors = 0;
          let finalSegment = '';
          let interimSegment = '';

          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i];
            let chosen = res[0]?.transcript ?? '';
            const altCount = Math.min(res.length || 1, 3);
            for (let a = 0; a < altCount; a++) {
              const altText = res[a]?.transcript?.trim() ?? '';
              if (altText && parseWakeWordPhrase(altText, appNameRef.current).triggered) {
                chosen = altText;
                break;
              }
            }
            if (res.isFinal) {
              finalSegment += ` ${chosen}`;
            } else {
              interimSegment += ` ${chosen}`;
            }
          }

          const finalText = finalSegment.trim();
          const interimText = interimSegment.trim();

          if (interimText) {
            setLastHeard(interimText);
          }

          if (!finalText) return;
          setLastHeard(finalText);

          // Check if wake phrase was spoken ("Mr Solanki ...")
          const wakeCheck = parseWakeWordPhrase(finalText, appNameRef.current);
          if (wakeCheck.triggered) {
            if (wakeCheck.commandAfterWake) {
              clearAwaitingState();
              playWakeChime();
              onCommandRef.current(wakeCheck.commandAfterWake);
            } else {
              enterAwaitingState();
            }
            return;
          }

          // If already awakened ("Mr Solanki" -> next sentence is the command)
          if (awaitingRef.current && finalText.length >= 2) {
            clearAwaitingState();
            onCommandRef.current(finalText);
          }
        };

        rec.onerror = (event) => {
          if (disposed) return;
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            setWakeError(
              'Microphone permission blocked. Allow mic access to use "Mr Solanki" wake word.'
            );
            setIsActiveListening(false);
            onDisableRef.current?.();
          } else if (event.error === 'audio-capture') {
            setWakeError('No microphone detected for hands-free wake word.');
            setIsActiveListening(false);
            onDisableRef.current?.();
          } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
            consecutiveErrors += 1;
            if (consecutiveErrors >= 5) {
              setWakeError('Hands-free listening paused due to network/mic error. Tap Wake Word to retry.');
              setIsActiveListening(false);
              onDisableRef.current?.();
            }
          }
        };

        rec.onend = () => {
          if (disposed) return;
          recognitionRef.current = null;
          setIsActiveListening(false);
          if (document.visibilityState === 'visible' && consecutiveErrors < 5) {
            const backoffMs = consecutiveErrors > 0 ? Math.min(6000, 800 * 2 ** consecutiveErrors) : 450;
            restartTimerRef.current = window.setTimeout(() => {
              startLoop();
            }, backoffMs);
          }
        };

        rec.start();
      } catch {
        recognitionRef.current = null;
        setIsActiveListening(false);
      }
    };

    const resumeIfVisible = () => {
      if (disposed) return;
      if (document.visibilityState === 'visible' && !recognitionRef.current) {
        if (restartTimerRef.current !== null) {
          window.clearTimeout(restartTimerRef.current);
          restartTimerRef.current = null;
        }
        startLoop();
      }
    };

    if (document.visibilityState === 'visible') {
      startLoop();
    }

    document.addEventListener('visibilitychange', resumeIfVisible);
    window.addEventListener('focus', resumeIfVisible);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', resumeIfVisible);
      window.removeEventListener('focus', resumeIfVisible);
      stopNow();
    };
  }, [clearAwaitingState, enabled, enterAwaitingState, language, paused]);

  useEffect(() => {
    return () => {
      clearAwaitingState();
    };
  }, [clearAwaitingState]);

  const clearWakeError = useCallback(() => setWakeError(null), []);

  return {
    isSupported,
    isActiveListening,
    isAwaitingCommand,
    lastHeard,
    wakeError,
    clearWakeError,
  };
}
