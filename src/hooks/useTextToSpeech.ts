import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceLanguage } from '../types/chat';
import { detectTextLanguage, stripMarkdownForSpeech } from '../utils/storage';

export function useTextToSpeech() {
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingMessageId, setLoadingMessageId] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const activeRequestIdRef = useRef<number>(0);

  const stop = useCallback(() => {
    activeRequestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser synthesis cancel issues
      }
    }
    setSpeakingMessageId(null);
    setLoadingMessageId(null);
  }, []);

  const speakWithNativeSpeech = useCallback(
    (
      messageId: string,
      cleanText: string,
      lang: VoiceLanguage,
      requestId: number,
      onErrorFallback?: () => void
    ): boolean => {
      if (
        typeof window === 'undefined' ||
        !('speechSynthesis' in window) ||
        typeof SpeechSynthesisUtterance === 'undefined'
      ) {
        return false;
      }

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = lang;
        utterance.rate = 1.02;

        const voices = window.speechSynthesis.getVoices();
        const langPrefix = lang.split('-')[0].toLowerCase();
        const matchingVoice =
          voices.find((v) => v.lang.toLowerCase() === lang.toLowerCase()) ??
          voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
        if (matchingVoice) {
          utterance.voice = matchingVoice;
        }

        let fellBack = false;
        utterance.onstart = () => {
          if (activeRequestIdRef.current !== requestId) return;
          setLoadingMessageId(null);
          setSpeakingMessageId(messageId);
        };
        utterance.onend = () => {
          if (activeRequestIdRef.current !== requestId || fellBack) return;
          setSpeakingMessageId(null);
          setLoadingMessageId(null);
        };
        utterance.onerror = (event) => {
          if (activeRequestIdRef.current !== requestId) return;
          const errCode = typeof event?.error === 'string' ? event.error : '';
          if (errCode === 'canceled' || errCode === 'interrupted') {
            return;
          }
          if (onErrorFallback && !fellBack) {
            fellBack = true;
            onErrorFallback();
            return;
          }
          setSpeakingMessageId(null);
          setLoadingMessageId(null);
        };

        setLoadingMessageId(null);
        setSpeakingMessageId(messageId);
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const playDataUrl = useCallback(
    async (messageId: string, dataUrl: string, requestId: number) => {
      if (activeRequestIdRef.current !== requestId) return;

      const audio = new Audio(dataUrl);
      audioRef.current = audio;

      audio.onended = () => {
        if (activeRequestIdRef.current === requestId) {
          setSpeakingMessageId(null);
          audioRef.current = null;
        }
      };

      audio.onerror = () => {
        if (activeRequestIdRef.current === requestId) {
          setSpeakingMessageId(null);
          audioRef.current = null;
        }
      };

      setLoadingMessageId(null);
      setSpeakingMessageId(messageId);
      await audio.play();
    },
    []
  );

  const speak = useCallback(
    async (messageId: string, text: string, preferredLanguage: VoiceLanguage) => {
      setTtsError(null);

      // Toggle off if already playing/loading this message
      if (speakingMessageId === messageId || loadingMessageId === messageId) {
        stop();
        return;
      }

      stop();
      const requestId = ++activeRequestIdRef.current;
      const cleanText = stripMarkdownForSpeech(text);
      if (!cleanText) return;

      const detectedLang = detectTextLanguage(cleanText, preferredLanguage);

      const runServerTtsFallback = async () => {
        if (activeRequestIdRef.current !== requestId) return;
        const cached = audioCacheRef.current.get(messageId);
        if (cached) {
          try {
            await playDataUrl(messageId, cached, requestId);
            return;
          } catch {
            // Continue to fresh fetch
          }
        }

        setSpeakingMessageId(null);
        setLoadingMessageId(messageId);

        try {
          const response = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cleanText,
              language: detectedLang,
            }),
          });

          if (activeRequestIdRef.current !== requestId) return;

          if (!response.ok) {
            setLoadingMessageId(null);
            setTtsError('Audio playback is unavailable right now.');
            return;
          }

          const data = (await response.json()) as {
            audioBase64?: string;
            mimeType?: string;
          };

          if (activeRequestIdRef.current !== requestId) return;

          if (!data.audioBase64) {
            setLoadingMessageId(null);
            setTtsError('Audio playback is unavailable right now.');
            return;
          }

          const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          audioCacheRef.current.set(messageId, dataUrl);
          await playDataUrl(messageId, dataUrl, requestId);
        } catch {
          if (activeRequestIdRef.current === requestId) {
            setLoadingMessageId(null);
            setTtsError('Could not play voice reply.');
          }
        }
      };

      // Instant-first: native browser SpeechSynthesis speaks in <50ms, falling back to server TTS on error
      if (
        speakWithNativeSpeech(messageId, cleanText, detectedLang, requestId, () => {
          void runServerTtsFallback();
        })
      ) {
        return;
      }

      await runServerTtsFallback();
    },
    [loadingMessageId, playDataUrl, speakWithNativeSpeech, speakingMessageId, stop]
  );

  // Warm up browser voice list early so first speech is instantaneous
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // Ignore
      }
    }
    return () => {
      stop();
    };
  }, [stop]);

  const clearTtsError = useCallback(() => setTtsError(null), []);

  return {
    speakingMessageId,
    loadingMessageId,
    ttsError,
    speak,
    stop,
    clearTtsError,
  };
}
