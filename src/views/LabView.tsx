import { useState } from 'react';
import {
  Camera,
  CameraOff,
  Download,
  Loader2,
  Mic,
  Smartphone,
  Sparkles,
  Terminal,
  Trash2,
  Volume2,
} from 'lucide-react';
import { HolographicCore } from '../components/HolographicCore';
import { SafeMarkdown } from '../components/SafeMarkdown';
import { GESTURE_LABELS, type CameraStatus } from '../hooks/useHandGestures';
import type { MotionReading, SensorStatus } from '../hooks/useShakeDetector';
import { runJarvisTool } from '../services/api';
import type {
  CorePalette,
  CoreState,
  GestureActionId,
  GestureConfig,
  GestureId,
  LabEntry,
  ShakeSettings,
} from '../types/jarvis';

interface LabViewProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  detectedGesture: GestureId | null;
  handsCount: number;
  lastTriggeredGesture: { gesture: GestureId; at: number } | null;
  onStartCamera: () => void;
  onStopCamera: () => void;
  gestureConfig: GestureConfig;
  onUpdateGestureConfig: (next: GestureConfig) => void;
  shakeSettings: ShakeSettings;
  onUpdateShakeSettings: (next: ShakeSettings) => void;
  sensorStatus: SensorStatus;
  motionReading: MotionReading;
  lastPeak: number;
  needsMotionPermission: boolean;
  onRequestMotionPermission: () => Promise<boolean>;
  onTriggerWakeTest: () => void;
  corePalette: CorePalette;
  onChangeCorePalette: (p: CorePalette) => void;
  onTestVoice: (phrase: string) => void;
  onStartMicTest: () => void;
  isListening: boolean;
  isSpeaking: boolean;
  labLog: LabEntry[];
  onAddLabEntry: (category: LabEntry['category'], title: string, detail: string) => void;
  onClearLabLog: () => void;
}

const ACTION_OPTIONS: Array<{ id: GestureActionId; label: string }> = [
  { id: 'open_home', label: 'Abrir panel principal' },
  { id: 'pause_action', label: 'Pausar acción / voz' },
  { id: 'confirm_action', label: 'Confirmar acción pendiente' },
  { id: 'next_tool', label: 'Cambiar de herramienta' },
  { id: 'select_element', label: 'Seleccionar elemento' },
  { id: 'show_greeting', label: 'Mostrar saludo de bienvenida' },
];

const SENSOR_STATUS_LABEL: Record<SensorStatus, string> = {
  unsupported: 'No disponible en este navegador',
  inactive: 'Desactivado',
  permission_required: 'Requiere permiso del usuario',
  denied: 'Permiso denegado',
  active: 'Escuchando acelerómetro',
  no_signal: 'Sin señal de movimiento (usa un teléfono Android)',
};

export function LabView({
  videoRef,
  canvasRef,
  cameraStatus,
  cameraError,
  detectedGesture,
  handsCount,
  lastTriggeredGesture,
  onStartCamera,
  onStopCamera,
  gestureConfig,
  onUpdateGestureConfig,
  shakeSettings,
  onUpdateShakeSettings,
  sensorStatus,
  motionReading,
  lastPeak,
  needsMotionPermission,
  onRequestMotionPermission,
  onTriggerWakeTest,
  corePalette,
  onChangeCorePalette,
  onTestVoice,
  onStartMicTest,
  isListening,
  isSpeaking,
  labLog,
  onAddLabEntry,
  onClearLabLog,
}: LabViewProps) {
  const [previewState, setPreviewState] = useState<CoreState>('idle');
  const [previewIntensity, setPreviewIntensity] = useState(1);
  const [voicePhrase, setVoicePhrase] = useState(
    'Hola, estoy aquí. ¿En qué puedo ayudarte?'
  );
  const [commandInput, setCommandInput] = useState('');
  const [commandOutput, setCommandOutput] = useState('');
  const [commandLoading, setCommandLoading] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState<'todos' | LabEntry['category']>('todos');

  const handleTestCommand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim() || commandLoading) return;
    setCommandLoading(true);
    setCommandError(null);
    try {
      const result = await runJarvisTool('command', commandInput.trim());
      setCommandOutput(result);
      onAddLabEntry('comando', 'Comando analizado', commandInput.trim());
    } catch (err) {
      setCommandError(err instanceof Error ? err.message : 'Error al probar comando.');
    } finally {
      setCommandLoading(false);
    }
  };

  const handleExportLog = () => {
    const blob = new Blob([JSON.stringify(labLog, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-lab-log-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLog =
    logFilter === 'todos' ? labLog : labLog.filter((item) => item.category === logFilter);

  const deltaPct = Math.min(100, (motionReading.delta / Math.max(shakeSettings.threshold, 1)) * 100);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Laboratorio</h1>
        <p className="text-sm text-slate-400 mt-1">
          Entorno de pruebas para MediaPipe Hands, sensores de movimiento, voz, comandos y núcleo holográfico
        </p>
      </div>

      {/* Camera & MediaPipe Hands */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-50">
              Cámara y reconocimiento de manos
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Detección real en el navegador con MediaPipe Hands (procesamiento local)
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {cameraStatus === 'active' || cameraStatus === 'loading' ? (
              <button
                type="button"
                onClick={onStopCamera}
                className="min-h-[44px] px-4 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-100 hover:bg-rose-500/30 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <CameraOff className="w-4 h-4" />
                Detener cámara
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartCamera}
                className="min-h-[44px] px-4 rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                Iniciar cámara
              </button>
            )}
          </div>
        </div>

        {cameraError && (
          <div className="rounded-xl px-4 py-3 bg-rose-950/45 border border-rose-500/35 text-xs text-rose-200">
            {cameraError}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Video Canvas Viewport */}
          <div className="lg:col-span-7 relative rounded-2xl overflow-hidden bg-[#040914] border border-sky-400/20 aspect-[4/3]">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full object-cover -scale-x-100 pointer-events-none"
            />
            {cameraStatus !== 'active' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#040914]/90">
                {cameraStatus === 'loading' ? (
                  <>
                    <Loader2 className="w-8 h-8 text-cyan-300 animate-spin" />
                    <p className="text-sm text-slate-200 mt-3">
                      Cargando cámara y modelo MediaPipe Hands...
                    </p>
                  </>
                ) : (
                  <>
                    <Camera className="w-8 h-8 text-slate-500" />
                    <p className="text-sm text-slate-300 mt-3">Cámara detenida</p>
                    <p className="text-xs text-slate-500 mt-1 max-w-xs">
                      Pulsa Iniciar cámara y acepta el permiso del navegador para visualizar los puntos de tu mano y los gestos detectados.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Live Readout + Gesture Settings */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-xl p-4 bg-[#040a18] border border-sky-400/15 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Manos detectadas</span>
                <span className="font-mono text-cyan-300 tabular-nums">{handsCount}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Gesto actual</span>
                <span className="font-mono text-slate-100">
                  {detectedGesture ? GESTURE_LABELS[detectedGesture].label : 'Ninguno'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Última acción disparada</span>
                <span className="font-mono text-sky-300">
                  {lastTriggeredGesture
                    ? GESTURE_LABELS[lastTriggeredGesture.gesture].label
                    : '—'}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="gesture-cooldown" className="text-slate-300">
                  Intervalo entre gestos
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {(gestureConfig.cooldownMs / 1000).toFixed(1)} s
                </span>
              </div>
              <input
                id="gesture-cooldown"
                type="range"
                min={800}
                max={4000}
                step={200}
                value={gestureConfig.cooldownMs}
                onChange={(e) =>
                  onUpdateGestureConfig({
                    ...gestureConfig,
                    cooldownMs: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <label className="flex items-center justify-between gap-3 text-sm text-slate-200 cursor-pointer pt-1">
              <span>Ejecutar acciones al detectar gesto</span>
              <input
                type="checkbox"
                checked={gestureConfig.enabled}
                onChange={(e) =>
                  onUpdateGestureConfig({ ...gestureConfig, enabled: e.target.checked })
                }
                className="w-4 h-4 accent-cyan-400 rounded"
              />
            </label>
          </div>
        </div>

        {/* Gesture Configuration Table */}
        <div className="pt-2 overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-sky-400/14 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Gesto</th>
                <th className="py-2.5 pr-4 font-medium">Acción asignada</th>
                <th className="py-2.5 font-medium text-right">Confirmar antes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-400/10">
              {(Object.keys(GESTURE_LABELS) as GestureId[]).map((g) => (
                <tr key={g}>
                  <td className="py-2.5 pr-4 font-medium text-slate-200 whitespace-nowrap">
                    {GESTURE_LABELS[g].label}
                  </td>
                  <td className="py-2.5 pr-4">
                    <select
                      aria-label={`Acción para ${GESTURE_LABELS[g].label}`}
                      value={gestureConfig.mappings[g]}
                      onChange={(e) =>
                        onUpdateGestureConfig({
                          ...gestureConfig,
                          mappings: {
                            ...gestureConfig.mappings,
                            [g]: e.target.value as GestureActionId,
                          },
                        })
                      }
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#040a18] border border-sky-400/20 text-xs text-slate-100"
                    >
                      {ACTION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 text-right">
                    <input
                      type="checkbox"
                      aria-label={`Pedir confirmación para ${GESTURE_LABELS[g].label}`}
                      checked={gestureConfig.requireConfirmation[g]}
                      onChange={(e) =>
                        onUpdateGestureConfig({
                          ...gestureConfig,
                          requireConfirmation: {
                            ...gestureConfig.requireConfirmation,
                            [g]: e.target.checked,
                          },
                        })
                      }
                      className="w-4 h-4 accent-cyan-400 rounded cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Motion Sensor Test + Voice Test */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Accelerometer Lab */}
        <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-50 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-cyan-300" />
                Prueba de sensores
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">{SENSOR_STATUS_LABEL[sensorStatus]}</p>
            </div>
            <button
              type="button"
              onClick={onTriggerWakeTest}
              className="min-h-[40px] px-3 rounded-xl border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/15 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Probar aviso
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={shakeSettings.enabled}
                onChange={(e) =>
                  onUpdateShakeSettings({ ...shakeSettings, enabled: e.target.checked })
                }
                className="w-4 h-4 accent-cyan-400 rounded"
              />
              <span>Activar sensor</span>
            </label>
            {needsMotionPermission && (
              <button
                type="button"
                onClick={onRequestMotionPermission}
                className="min-h-[38px] px-3 rounded-lg bg-cyan-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                Permitir movimiento
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-center">
            {[
              ['Eje X', motionReading.x],
              ['Eje Y', motionReading.y],
              ['Eje Z', motionReading.z],
            ].map(([label, val]) => (
              <div
                key={String(label)}
                className="rounded-xl p-3 bg-[#040a18] border border-sky-400/12"
              >
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className="text-base font-mono text-slate-100 tabular-nums mt-0.5">
                  {Number(val).toFixed(2)}
                </p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Delta de sacudida vs. umbral</span>
              <span className="font-mono text-cyan-300 tabular-nums">
                {motionReading.delta.toFixed(1)} / {shakeSettings.threshold} m/s²
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-900 overflow-hidden border border-sky-400/15">
              <div
                style={{ width: `${deltaPct}%` }}
                className="h-full bg-gradient-to-r from-blue-500 to-cyan-300 transition-[width] duration-75"
              />
            </div>
            {lastPeak > 0 && (
              <p className="text-[11px] text-slate-500 tabular-nums">
                Último pico detectado: {lastPeak.toFixed(2)} m/s²
              </p>
            )}
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed">
            Nota: El navegador únicamente detecta sacudidas mientras la aplicación permanece abierta y visible en pantalla.
          </p>
        </section>

        {/* Voice & Command Lab */}
        <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="space-y-3">
            <h2 className="text-lg font-semibold text-slate-50 flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-cyan-300" />
              Prueba de voz
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={voicePhrase}
                onChange={(e) => setVoicePhrase(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
              />
              <button
                type="button"
                onClick={() => onTestVoice(voicePhrase)}
                className="min-h-[42px] px-4 rounded-xl border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/15 text-xs font-medium cursor-pointer whitespace-nowrap"
              >
                {isSpeaking ? 'Reproduciendo...' : 'Reproducir'}
              </button>
              <button
                type="button"
                onClick={onStartMicTest}
                className="min-h-[42px] px-4 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-3.5 h-3.5" />
                {isListening ? 'Escuchando' : 'Probar mic'}
              </button>
            </div>
          </div>

          <div className="border-t border-sky-400/12 pt-4 space-y-3">
            <h2 className="text-base font-semibold text-slate-50 flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-300" />
              Prueba de comandos
            </h2>
            <form onSubmit={handleTestCommand} className="flex gap-2">
              <input
                type="text"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                placeholder="Ej: Resume las tareas pendientes de alta prioridad"
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={commandLoading || !commandInput.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                {commandLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Analizar
              </button>
            </form>
            {commandError && <p className="text-xs text-rose-300">{commandError}</p>}
            {commandOutput && (
              <div className="rounded-xl p-3.5 bg-[#040a18] border border-sky-400/15 max-h-48 overflow-y-auto">
                <SafeMarkdown text={commandOutput} />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Holographic Core Playground */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-5 flex justify-center">
            <HolographicCore
              state={previewState}
              palette={corePalette}
              intensity={previewIntensity}
              size={220}
              interactive={false}
            />
          </div>
          <div className="lg:col-span-7 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-50">
                Animaciones holográficas
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Previsualiza estados del núcleo y elige la paleta activa para toda la aplicación
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-400">Estado visual</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['idle', 'Espera'],
                    ['listening', 'Escuchando'],
                    ['thinking', 'Pensando'],
                    ['speaking', 'Hablando'],
                    ['waking', 'Despertando'],
                  ] as const
                ).map(([st, label]) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setPreviewState(st)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                      previewState === st
                        ? 'bg-cyan-500/20 border border-cyan-400/45 text-cyan-200'
                        : 'border border-slate-700 text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs text-slate-400">Paleta cromática del núcleo</p>
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['cyan', 'Cian'],
                    ['electric', 'Azul eléctrico'],
                    ['aurora', 'Aurora'],
                    ['cobalt', 'Cobalto'],
                  ] as const
                ).map(([pal, label]) => (
                  <button
                    key={pal}
                    type="button"
                    onClick={() => onChangeCorePalette(pal)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                      corePalette === pal
                        ? 'bg-blue-600/30 border border-sky-400/50 text-sky-100'
                        : 'border border-slate-700 text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 max-w-sm">
              <div className="flex justify-between text-xs">
                <label htmlFor="core-intensity" className="text-slate-400">
                  Intensidad lumínica
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {previewIntensity.toFixed(1)}x
                </span>
              </div>
              <input
                id="core-intensity"
                type="range"
                min={0.6}
                max={1.5}
                step={0.1}
                value={previewIntensity}
                onChange={(e) => setPreviewIntensity(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Experiment Log */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-50">Registro de experimentos</h2>
            <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
              {labLog.length} eventos registrados localmente
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportLog}
              disabled={labLog.length === 0}
              className="min-h-[38px] px-3 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar
            </button>
            <button
              type="button"
              onClick={onClearLabLog}
              disabled={labLog.length === 0}
              className="min-h-[38px] px-3 rounded-xl border border-slate-700 text-slate-300 hover:text-rose-300 hover:border-rose-400/30 text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpiar
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['todos', 'gesto', 'sensor', 'voz', 'comando', 'sistema'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setLogFilter(cat)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                logFilter === cat
                  ? 'bg-cyan-500/18 border border-cyan-400/40 text-cyan-200'
                  : 'border border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {filteredLog.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            Aún no hay eventos en esta categoría. Interactúa con gestos, sensores o voz para registrar pruebas.
          </p>
        ) : (
          <div className="divide-y divide-sky-400/10 max-h-64 overflow-y-auto rounded-xl border border-sky-400/12">
            {filteredLog.map((entry) => (
              <div
                key={entry.id}
                className="px-4 py-2.5 bg-[#040a18]/65 flex items-baseline justify-between gap-4 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono text-cyan-300 capitalize">{entry.category}</span>
                  <span className="mx-2 text-slate-600" aria-hidden="true">·</span>
                  <span className="font-medium text-slate-100">{entry.title}</span>
                  <p className="text-slate-400 mt-0.5 truncate">{entry.detail}</p>
                </div>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                  {new Date(entry.timestamp).toLocaleTimeString('es-ES', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
