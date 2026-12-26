import { useCallback, useEffect, useRef, useState } from 'react';
import type { VoiceSettings } from '../types/jarvis';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function useVoiceEngine(settings: VoiceSettings) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);
  const speakTimerRef = useRef<number>(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const speechRecognitionSupported = Boolean(getSpeechRecognitionCtor());
  const speechSynthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  // Load available browser voices
  useEffect(() => {
    if (!speechSynthesisSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      const sorted = [...list].sort((a, b) => {
        const aEs = a.lang.toLowerCase().startsWith('es') ? 0 : 1;
        const bEs = b.lang.toLowerCase().startsWith('es') ? 0 : 1;
        if (aEs !== bEs) return aEs - bEs;
        return a.name.localeCompare(b.name);
      });
      setVoices(sorted);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [speechSynthesisSupported]);

  const stopMicMeter = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startMicMeter = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length / 180;
        setAudioLevel(Math.min(1, avg));
        rafRef.current = window.requestAnimationFrame(tick);
      };
      rafRef.current = window.requestAnimationFrame(tick);
    } catch {
      // Meter is optional visual enhancement; SpeechRecognition handles permission error
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speakTimerRef.current) {
      window.clearInterval(speakTimerRef.current);
      speakTimerRef.current = 0;
    }
    if (speechSynthesisSupported) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setAudioLevel(0);
  }, [speechSynthesisSupported]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if already stopped
      }
      recognitionRef.current = null;
    }
    stopMicMeter();
    setIsListening(false);
    setInterimTranscript('');
  }, [stopMicMeter]);

  const speak = useCallback(
    (text: string, onDone?: () => void) => {
      if (!speechSynthesisSupported) {
        setError('Este navegador no dispone de síntesis de voz.');
        onDone?.();
        return;
      }
      const clean = text
        .replace(/```[\s\S]*?```/g, ' Bloque de código omitido en lectura de voz. ')
        .replace(/[#*_`>~]/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();

      if (!clean) {
        onDone?.();
        return;
      }

      stopSpeaking();
      setError(null);

      const utterance = new SpeechSynthesisUtterance(clean);
      const current = settingsRef.current;
      const available = window.speechSynthesis.getVoices();
      const chosen =
        available.find((v) => v.voiceURI === current.voiceURI) ??
        available.find((v) => v.lang.toLowerCase().startsWith('es-mx')) ??
        available.find((v) => v.lang.toLowerCase().startsWith('es-es')) ??
        available.find((v) => v.lang.toLowerCase().startsWith('es')) ??
        null;

      if (chosen) {
        utterance.voice = chosen;
        utterance.lang = chosen.lang;
      } else {
        utterance.lang = 'es-ES';
      }

      utterance.volume = Math.min(1, Math.max(0, current.volume));
      utterance.rate = Math.min(1.8, Math.max(0.6, current.rate));

      utterance.onstart = () => {
        setIsSpeaking(true);
        let phase = 0;
        speakTimerRef.current = window.setInterval(() => {
          phase += 0.35;
          setAudioLevel(0.28 + Math.abs(Math.sin(phase)) * 0.42 + Math.random() * 0.14);
        }, 80);
      };

      const finish = () => {
        if (speakTimerRef.current) {
          window.clearInterval(speakTimerRef.current);
          speakTimerRef.current = 0;
        }
        setIsSpeaking(false);
        setAudioLevel(0);
        onDone?.();
      };

      utterance.onend = finish;
      utterance.onerror = (ev) => {
        if (ev.error !== 'canceled' && ev.error !== 'interrupted') {
          setError('No se pudo reproducir la respuesta por voz.');
        }
        finish();
      };

      window.speechSynthesis.speak(utterance);
    },
    [speechSynthesisSupported, stopSpeaking]
  );

  const startListening = useCallback(
    (onFinalTranscript: (text: string) => void, lang = 'es-ES') => {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError(
          'El reconocimiento de voz no está disponible en este navegador. Usa Chrome en Android o escritorio, o escribe en el modo chat.'
        );
        return;
      }

      // Interrupt ongoing speech cleanly when user speaks
      stopSpeaking();
      stopListening();
      setError(null);
      setInterimTranscript('');

      const recognition = new Ctor();
      recognition.lang = lang;
      recognition.continuous = false;
      recognition.interimResults = true;

      let finalCaptured = '';

      recognition.onstart = () => {
        setIsListening(true);
        void startMicMeter();
      };

      recognition.onresult = (event) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalCaptured += ` ${text}`;
          } else {
            interim += text;
          }
        }
        setInterimTranscript((finalCaptured + ' ' + interim).trim());
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError(
            'Permiso de micrófono denegado. Habilítalo en los ajustes del navegador para usar el modo voz.'
          );
        } else if (event.error === 'no-speech') {
          setError('No se detectó voz. Intenta hablar más cerca del micrófono.');
        } else if (event.error === 'audio-capture') {
          setError('No se encontró un micrófono disponible en este dispositivo.');
        } else if (event.error !== 'aborted') {
          setError(`Error de reconocimiento de voz: ${event.error}.`);
        }
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        stopMicMeter();
        setIsListening(false);
        const committed = finalCaptured.trim();
        setInterimTranscript('');
        if (committed) {
          onFinalTranscript(committed);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setError('No se pudo iniciar el micrófono. Verifica los permisos del dispositivo.');
        setIsListening(false);
        recognitionRef.current = null;
      }
    },
    [startMicMeter, stopListening, stopMicMeter, stopSpeaking]
  );

  useEffect(() => {
    return () => {
      stopListening();
      stopSpeaking();
    };
  }, [stopListening, stopSpeaking]);

  return {
    isListening,
    isSpeaking,
    interimTranscript,
    audioLevel,
    voices,
    error,
    clearError: () => setError(null),
    speechRecognitionSupported,
    speechSynthesisSupported,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
}
