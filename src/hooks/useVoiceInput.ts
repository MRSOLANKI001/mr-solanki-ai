import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceLanguage } from '../types/chat';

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

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function resolveRecognitionLang(language: VoiceLanguage): string {
  // Use Indian English ('en-IN') for English mode so Indian/Gujarati accents & app names
  // ("YouTube khol", "WhatsApp open kar", "PhonePe") transcribe far more accurately.
  return language === 'en-US' ? 'en-IN' : language;
}

function pickBestAlternative(
  result: SpeechRecognitionResult,
  isQuickCommand?: (text: string) => boolean
): string {
  const primary = result[0]?.transcript ?? '';
  if (!isQuickCommand) return primary;
  const count = Math.min(result.length || 1, 3);
  for (let idx = 0; idx < count; idx++) {
    const candidate = result[idx]?.transcript?.trim() ?? '';
    if (candidate && isQuickCommand(candidate)) {
      return candidate;
    }
  }
  return primary;
}

interface UseVoiceInputOptions {
  language: VoiceLanguage;
  onTranscript: (text: string, isFinal: boolean) => void;
  isQuickCommand?: (text: string) => boolean;
}

export function useVoiceInput({
  language,
  onTranscript,
  isQuickCommand,
}: UseVoiceInputOptions) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const latestInterimRef = useRef('');
  const hasSentFinalRef = useRef(false);
  const silenceCommitTimerRef = useRef<number | null>(null);

  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const isQuickCommandRef = useRef(isQuickCommand);
  isQuickCommandRef.current = isQuickCommand;

  const clearSilenceTimer = useCallback(() => {
    if (silenceCommitTimerRef.current !== null) {
      window.clearTimeout(silenceCommitTimerRef.current);
      silenceCommitTimerRef.current = null;
    }
  }, []);

  const stopRecordingTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  const stopListening = useCallback(() => {
    clearSilenceTimer();
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore stop race
      }
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop race
      }
    }
    setIsListening(false);
  }, [clearSilenceTimer]);

  const startMediaRecorderFallback = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setVoiceError('Microphone is not supported in this browser. Please type your message.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const supportedMimeType =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredMimeTypes.find((type) => MediaRecorder.isTypeSupported(type))
          : undefined;

      const recorder = supportedMimeType
        ? new MediaRecorder(stream, { mimeType: supportedMimeType })
        : new MediaRecorder(stream);
      const actualMimeType = recorder.mimeType || supportedMimeType || 'audio/webm';
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stopRecordingTracks();
        setIsListening(false);
        const blob = new Blob(audioChunksRef.current, { type: actualMimeType });
        if (blob.size < 400) return;

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = typeof reader.result === 'string' ? reader.result : '';
              const payload = result.includes(',') ? result.split(',')[1] : result;
              resolve(payload);
            };
            reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
            reader.readAsDataURL(blob);
          });

          const response = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: actualMimeType.split(';')[0] || 'audio/webm',
              language,
            }),
          });
          let data: { transcript?: string; error?: string } = {};
          const ct = response.headers.get('content-type') || '';
          if (ct.includes('application/json')) {
            data = (await response.json()) as { transcript?: string; error?: string };
          }
          if (!response.ok) {
            setVoiceError(data.error ?? 'Could not transcribe voice input.');
          } else if (data.transcript) {
            onTranscriptRef.current(data.transcript, true);
          }
        } catch {
          setVoiceError('Could not transcribe voice input. Please try again.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsListening(true);
    } catch {
      stopRecordingTracks();
      setVoiceError('Microphone permission was denied. Allow microphone access to use voice input.');
    }
  }, [language, stopRecordingTracks]);

  const startListening = useCallback(() => {
    setVoiceError(null);
    clearSilenceTimer();
    latestInterimRef.current = '';
    hasSentFinalRef.current = false;

    const RecognitionCtor = getSpeechRecognitionCtor();

    if (!RecognitionCtor) {
      void startMediaRecorderFallback();
      return;
    }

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
      const recognition = new RecognitionCtor();
      recognitionRef.current = recognition;
      recognition.lang = resolveRecognitionLang(language);
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;

      recognition.onstart = () => {
        setIsListening(true);
      };

      recognition.onresult = (event) => {
        clearSilenceTimer();
        let interim = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = pickBestAlternative(result, isQuickCommandRef.current);
          if (result.isFinal) {
            finalTranscript += ` ${text}`;
          } else {
            interim += ` ${text}`;
          }
        }

        const cleanFinal = finalTranscript.trim();
        const cleanInterim = interim.trim();

        if (cleanFinal) {
          hasSentFinalRef.current = true;
          latestInterimRef.current = '';
          onTranscriptRef.current(cleanFinal, true);
          return;
        }

        if (cleanInterim) {
          latestInterimRef.current = cleanInterim;
          onTranscriptRef.current(cleanInterim, false);

          // Fast auto-commit when the spoken phrase already matches a deterministic command
          // (avoids Android Chrome's 2.5-4s silence delay before finalizing).
          if (isQuickCommandRef.current?.(cleanInterim)) {
            silenceCommitTimerRef.current = window.setTimeout(() => {
              if (!hasSentFinalRef.current && latestInterimRef.current) {
                const pending = latestInterimRef.current;
                hasSentFinalRef.current = true;
                latestInterimRef.current = '';
                try {
                  recognition.stop();
                } catch {
                  // Ignore stop race
                }
                onTranscriptRef.current(pending, true);
              }
            }, 650);
          }
        }
      };

      recognition.onerror = (event) => {
        clearSilenceTimer();
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setVoiceError('Microphone permission blocked. Allow mic access in browser settings.');
        } else if (event.error === 'network' || event.error === 'service-not-allowed') {
          // Some Android browsers fail Web Speech API with 'network' — wait briefly for hardware
          // mic release before starting MediaRecorder fallback.
          hasSentFinalRef.current = true;
          latestInterimRef.current = '';
          recognitionRef.current = null;
          window.setTimeout(() => {
            void startMediaRecorderFallback();
          }, 220);
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Tap the mic and speak clearly.');
        } else if (event.error !== 'aborted') {
          setVoiceError('Voice recognition could not complete. Try again or type your message.');
        }
      };

      recognition.onend = () => {
        clearSilenceTimer();
        setIsListening(false);
        recognitionRef.current = null;
        // Android Chrome often ends recognition with only an interim result (never setting isFinal=true).
        // Flush that interim transcript as final so the spoken command actually runs!
        if (!hasSentFinalRef.current && latestInterimRef.current) {
          const pending = latestInterimRef.current;
          hasSentFinalRef.current = true;
          latestInterimRef.current = '';
          onTranscriptRef.current(pending, true);
        }
      };

      recognition.start();
    } catch {
      setIsListening(false);
      void startMediaRecorderFallback();
    }
  }, [clearSilenceTimer, language, startMediaRecorderFallback]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  const clearVoiceError = useCallback(() => setVoiceError(null), []);

  useEffect(() => {
    return () => {
      clearSilenceTimer();
      hasSentFinalRef.current = true;
      latestInterimRef.current = '';
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore cleanup errors
        }
      }
      stopRecordingTracks();
    };
  }, [clearSilenceTimer, stopRecordingTracks]);

  return {
    isListening,
    isTranscribing,
    voiceError,
    toggleListening,
    stopListening,
    clearVoiceError,
  };
}
