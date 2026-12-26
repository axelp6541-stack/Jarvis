import { MessageSquare, Mic, MicOff, Square, Volume2 } from 'lucide-react';
import { HolographicCore } from '../components/HolographicCore';
import type { CorePalette, CoreState, VoiceSettings } from '../types/jarvis';

interface VoiceViewProps {
  coreState: CoreState;
  corePalette: CorePalette;
  audioLevel: number;
  isListening: boolean;
  isThinking: boolean;
  isSpeaking: boolean;
  interimTranscript: string;
  lastUserTranscript: string;
  lastAssistantReply: string;
  error: string | null;
  speechRecognitionSupported: boolean;
  speechSynthesisSupported: boolean;
  voices: SpeechSynthesisVoice[];
  voiceSettings: VoiceSettings;
  onUpdateVoiceSettings: (next: VoiceSettings) => void;
  onStartListening: () => void;
  onStopListening: () => void;
  onInterrupt: () => void;
  onReplayLast: () => void;
  onSwitchToChat: () => void;
}

export function VoiceView({
  coreState,
  corePalette,
  audioLevel,
  isListening,
  isThinking,
  isSpeaking,
  interimTranscript,
  lastUserTranscript,
  lastAssistantReply,
  error,
  speechRecognitionSupported,
  speechSynthesisSupported,
  voices,
  voiceSettings,
  onUpdateVoiceSettings,
  onStartListening,
  onStopListening,
  onInterrupt,
  onReplayLast,
  onSwitchToChat,
}: VoiceViewProps) {
  const statusHeadline = isListening
    ? 'Escuchando...'
    : isThinking
      ? 'Pensando...'
      : isSpeaking
        ? 'Hablando...'
        : 'Listo para escucharte';

  const statusHelper = isListening
    ? 'Habla con naturalidad. Pulsa detener cuando termines.'
    : isThinking
      ? 'JARVIS está procesando tu consulta con Gemini.'
      : isSpeaking
        ? 'Puedes interrumpir en cualquier momento.'
        : 'Toca el núcleo o el botón del micrófono para comenzar.';

  const handleCoreClick = () => {
    if (isListening) {
      onStopListening();
    } else if (isSpeaking || isThinking) {
      onInterrupt();
    } else {
      onStartListening();
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Modo voz</h1>
          <p className="text-sm text-slate-400 mt-0.5">
            Interacción hablada con reconocimiento de voz y síntesis configurable
          </p>
        </div>
        <button
          type="button"
          onClick={onSwitchToChat}
          className="min-h-[44px] px-4 rounded-xl border border-slate-700/80 text-slate-200 hover:bg-slate-800/70 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
        >
          <MessageSquare className="w-4 h-4" />
          Cambiar a texto
        </button>
      </div>

      {/* Main Voice Stage */}
      <section className="jarvis-panel jarvis-grid-bg rounded-3xl p-6 sm:p-10 flex flex-col items-center text-center">
        <HolographicCore
          state={coreState}
          palette={corePalette}
          audioLevel={audioLevel}
          size={280}
          onClick={handleCoreClick}
          ariaLabel={isListening ? 'Detener escucha' : 'Iniciar escucha'}
        />

        <div className="mt-4 space-y-1.5">
          <p className="text-xl sm:text-2xl font-semibold text-slate-50 font-display">
            {statusHeadline}
          </p>
          <p className="text-sm text-slate-400 max-w-md">{statusHelper}</p>
        </div>

        {/* Live Reactive Horizontal Wave Bars */}
        <div
          className="mt-6 h-12 flex items-center justify-center gap-1.5"
          aria-hidden="true"
        >
          {Array.from({ length: 18 }).map((_, i) => {
            const center = 8.5;
            const weight = 1 - Math.abs(i - center) / 10;
            const active = isListening || isSpeaking || isThinking;
            const heightPct = active
              ? Math.max(18, Math.min(100, (0.2 + audioLevel * 1.1) * (65 + Math.sin(i * 1.3 + audioLevel * 10) * 35) * weight))
              : 16;
            return (
              <span
                key={i}
                style={{ height: `${heightPct}%` }}
                className={`w-1.5 rounded-full transition-[height] duration-100 ${
                  isListening
                    ? 'bg-cyan-300'
                    : isSpeaking
                      ? 'bg-sky-400'
                      : isThinking
                        ? 'bg-blue-400'
                        : 'bg-slate-700'
                }`}
              />
            );
          })}
        </div>

        {/* Primary Voice Controls */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {isListening ? (
            <button
              type="button"
              onClick={onStopListening}
              className="min-h-[48px] px-6 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-100 hover:bg-rose-500/30 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <MicOff className="w-4 h-4" />
              Detener escucha
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartListening}
              disabled={!speechRecognitionSupported}
              className="min-h-[48px] px-6 rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-45 disabled:cursor-not-allowed font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              Hablar con JARVIS
            </button>
          )}

          {(isSpeaking || isThinking) && (
            <button
              type="button"
              onClick={onInterrupt}
              className="min-h-[48px] px-5 rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25 font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              Interrumpir
            </button>
          )}

          {lastAssistantReply && !isSpeaking && speechSynthesisSupported && (
            <button
              type="button"
              onClick={onReplayLast}
              className="min-h-[48px] px-4 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 font-medium text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              Repetir respuesta
            </button>
          )}
        </div>

        {/* Compatibility & Error Messages */}
        {!speechRecognitionSupported && (
          <div className="mt-5 w-full max-w-lg rounded-xl px-4 py-3 bg-amber-950/40 border border-amber-500/30 text-xs text-amber-200">
            Tu navegador no admite reconocimiento de voz nativo (SpeechRecognition). Puedes usar Chrome en Android o escritorio, o continuar en el modo texto.
          </div>
        )}

        {error && (
          <div className="mt-4 w-full max-w-lg rounded-xl px-4 py-3 bg-rose-950/45 border border-rose-500/35 text-xs text-rose-200">
            {error}
          </div>
        )}

        {/* Transcript Readout */}
        {(interimTranscript || lastUserTranscript || lastAssistantReply) && (
          <div className="mt-6 w-full max-w-2xl text-left space-y-3 border-t border-sky-400/14 pt-5">
            {(interimTranscript || lastUserTranscript) && (
              <div>
                <p className="text-[11px] font-mono text-cyan-300 mb-1">
                  {interimTranscript ? 'Escuchando en vivo' : 'Última frase'}
                </p>
                <p className="text-sm text-slate-100 leading-relaxed">
                  {interimTranscript || lastUserTranscript}
                </p>
              </div>
            )}
            {lastAssistantReply && (
              <div>
                <p className="text-[11px] font-mono text-sky-300 mb-1">Respuesta de JARVIS</p>
                <p className="text-sm text-slate-300 leading-relaxed line-clamp-6">
                  {lastAssistantReply}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Voice Synthesis Settings */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-50">Configuración de voz</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Ajusta la voz disponible en tu dispositivo, volumen y velocidad de lectura
            </p>
          </div>
          <label className="inline-flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={voiceSettings.autoSpeak}
              onChange={(e) =>
                onUpdateVoiceSettings({ ...voiceSettings, autoSpeak: e.target.checked })
              }
              className="w-4 h-4 accent-cyan-400 rounded"
            />
            <span>Leer respuestas</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="space-y-2">
            <label htmlFor="voice-select" className="block text-xs font-medium text-slate-300">
              Voz del sistema
            </label>
            <select
              id="voice-select"
              value={voiceSettings.voiceURI}
              disabled={!speechSynthesisSupported || voices.length === 0}
              onChange={(e) =>
                onUpdateVoiceSettings({ ...voiceSettings, voiceURI: e.target.value })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/60"
            >
              <option value="">Automática (español preferido)</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="voice-volume" className="font-medium text-slate-300">
                Volumen
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {Math.round(voiceSettings.volume * 100)}%
              </span>
            </div>
            <input
              id="voice-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={voiceSettings.volume}
              onChange={(e) =>
                onUpdateVoiceSettings({ ...voiceSettings, volume: Number(e.target.value) })
              }
              className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer mt-2"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="voice-rate" className="font-medium text-slate-300">
                Velocidad
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {voiceSettings.rate.toFixed(1)}x
              </span>
            </div>
            <input
              id="voice-rate"
              type="range"
              min={0.7}
              max={1.5}
              step={0.1}
              value={voiceSettings.rate}
              onChange={(e) =>
                onUpdateVoiceSettings({ ...voiceSettings, rate: Number(e.target.value) })
              }
              className="w-full accent-cyan-400 h-2 bg-slate-800 rounded-lg cursor-pointer mt-2"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
