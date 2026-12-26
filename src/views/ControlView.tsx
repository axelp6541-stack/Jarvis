import { useState } from 'react';
import {
  Hand,
  Home,
  Play,
  Plus,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { SensorStatus } from '../hooks/useShakeDetector';
import { createId } from '../services/storage';
import type {
  GestureConfig,
  QuickCommand,
  ShakeSettings,
} from '../types/jarvis';

interface ControlViewProps {
  shakeSettings: ShakeSettings;
  onUpdateShakeSettings: (next: ShakeSettings) => void;
  sensorStatus: SensorStatus;
  needsMotionPermission: boolean;
  onRequestMotionPermission: () => Promise<boolean>;
  onTriggerWakeTest: () => void;
  gestureConfig: GestureConfig;
  onUpdateGestureConfig: (next: GestureConfig) => void;
  onOpenLab: () => void;
  commands: QuickCommand[];
  onChangeCommands: (next: QuickCommand[]) => void;
  onExecuteCommand: (cmd: QuickCommand) => void;
}

const SENSOR_LABELS: Record<SensorStatus, string> = {
  unsupported: 'No compatible en este navegador',
  inactive: 'Desactivado',
  permission_required: 'Requiere autorización del dispositivo',
  denied: 'Permiso denegado',
  active: 'Activo en primer plano',
  no_signal: 'Sin señal de acelerómetro (abre en Android)',
};

export function ControlView({
  shakeSettings,
  onUpdateShakeSettings,
  sensorStatus,
  needsMotionPermission,
  onRequestMotionPermission,
  onTriggerWakeTest,
  gestureConfig,
  onUpdateGestureConfig,
  onOpenLab,
  commands,
  onChangeCommands,
  onExecuteCommand,
}: ControlViewProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newType, setNewType] = useState<QuickCommand['type']>('prompt');
  const [newTarget, setNewTarget] = useState('');
  const [newSensitive, setNewSensitive] = useState(false);

  const handleAddCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() || !newTarget.trim()) return;
    const item: QuickCommand = {
      id: createId('cmd'),
      label: newLabel.trim(),
      description: newDesc.trim() || 'Acción personalizada',
      type: newType,
      target: newTarget.trim(),
      sensitive: newSensitive,
    };
    onChangeCommands([...commands, item]);
    setNewLabel('');
    setNewDesc('');
    setNewTarget('');
    setNewSensitive(false);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Control y automatización</h1>
        <p className="text-sm text-slate-400 mt-1">
          Configura la activación por movimiento, los gestos y tus comandos rápidos personalizados
        </p>
      </div>

      {/* Shake to Wake Configuration */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-50">Agitar para despertar</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Estado: <span className="text-cyan-200">{SENSOR_LABELS[sensorStatus]}</span>
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm text-slate-100 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={shakeSettings.enabled}
              onChange={(e) =>
                onUpdateShakeSettings({ ...shakeSettings, enabled: e.target.checked })
              }
              className="w-4 h-4 accent-cyan-400 rounded"
            />
            <span>{shakeSettings.enabled ? 'Activado' : 'Desactivado'}</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="shake-threshold" className="text-slate-300">
                Sensibilidad (umbral de aceleración)
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {shakeSettings.threshold} m/s²
              </span>
            </div>
            <input
              id="shake-threshold"
              type="range"
              min={8}
              max={28}
              step={1}
              value={shakeSettings.threshold}
              onChange={(e) =>
                onUpdateShakeSettings({
                  ...shakeSettings,
                  threshold: Number(e.target.value),
                })
              }
              className="w-full accent-cyan-400"
            />
            <p className="text-[11px] text-slate-500">
              Valores más bajos = más sensible; más altos evitan activaciones accidentales.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="shake-cooldown" className="text-slate-300">
                Intervalo de seguridad
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {(shakeSettings.cooldownMs / 1000).toFixed(1)} s
              </span>
            </div>
            <input
              id="shake-cooldown"
              type="range"
              min={1500}
              max={8000}
              step={500}
              value={shakeSettings.cooldownMs}
              onChange={(e) =>
                onUpdateShakeSettings({
                  ...shakeSettings,
                  cooldownMs: Number(e.target.value),
                })
              }
              className="w-full accent-cyan-400"
            />
            <p className="text-[11px] text-slate-500">
              Tiempo mínimo entre dos activaciones consecutivas.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {needsMotionPermission && (
            <button
              type="button"
              onClick={onRequestMotionPermission}
              className="min-h-[42px] px-4 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-xs cursor-pointer"
            >
              Solicitar permiso del sensor
            </button>
          )}
          <button
            type="button"
            onClick={onTriggerWakeTest}
            className="min-h-[42px] px-4 rounded-xl border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/15 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            Probar activación
          </button>
        </div>

        <p className="text-xs text-slate-500 border-t border-sky-400/10 pt-3">
          Transparencia técnica: los navegadores web no permiten ejecutar sensores de movimiento en segundo plano cuando la pantalla está apagada o la pestaña está cerrada.
        </p>
      </section>

      {/* Gestures Quick Control */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center shrink-0">
            <Hand className="w-5 h-5 text-sky-300" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-50">Control por gestos (MediaPipe Hands)</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {gestureConfig.enabled
                ? 'Acciones por gestos habilitadas cuando la cámara está activa.'
                : 'Acciones desactivadas. Inicia la cámara desde el Laboratorio.'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={gestureConfig.enabled}
              onChange={(e) =>
                onUpdateGestureConfig({ ...gestureConfig, enabled: e.target.checked })
              }
              className="w-4 h-4 accent-cyan-400 rounded"
            />
            <span>Habilitar</span>
          </label>
          <button
            type="button"
            onClick={onOpenLab}
            className="min-h-[40px] px-4 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 text-xs font-medium cursor-pointer"
          >
            Configurar en Laboratorio
          </button>
        </div>
      </section>

      {/* Quick Commands & Automations */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-50">Accesos rápidos y comandos</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Las acciones marcadas como sensibles pedirán tu confirmación explícita antes de ejecutarse
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {commands.map((cmd) => (
            <div
              key={cmd.id}
              className="rounded-xl p-4 bg-[#040a18]/75 border border-sky-400/15 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-100 truncate">
                  {cmd.label}
                  {cmd.sensitive && (
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-300 inline ml-1.5" aria-label="Requiere confirmación" />
                  )}
                </p>
                <p className="text-xs text-slate-400 truncate mt-0.5">{cmd.description}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onExecuteCommand(cmd)}
                  aria-label={`Ejecutar ${cmd.label}`}
                  className="min-w-[40px] min-h-[40px] rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/25 flex items-center justify-center cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChangeCommands(commands.filter((c) => c.id !== cmd.id))}
                  aria-label={`Eliminar ${cmd.label}`}
                  className="min-w-[40px] min-h-[40px] rounded-xl text-slate-500 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Add Custom Command Form */}
        <form
          onSubmit={handleAddCommand}
          className="pt-4 border-t border-sky-400/12 space-y-3"
        >
          <p className="text-xs font-medium text-slate-300">Crear acción personalizada</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Nombre del acceso rápido"
              className="min-h-[42px] px-3.5 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500"
            />
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value as QuickCommand['type'])}
              className="min-h-[42px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
            >
              <option value="prompt">Enviar instrucción a Gemini</option>
              <option value="tool">Abrir herramienta (code, search, translator...)</option>
              <option value="navigate">Ir a sección (home, chat, voice, lab, memory)</option>
              <option value="voice">Activar modo voz</option>
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={newTarget}
              onChange={(e) => setNewTarget(e.target.value)}
              placeholder={
                newType === 'prompt'
                  ? 'Texto de la instrucción'
                  : newType === 'tool'
                    ? 'Ej: summarizer'
                    : newType === 'navigate'
                      ? 'Ej: lab'
                      : 'start'
              }
              className="min-h-[42px] px-3.5 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Descripción breve (opcional)"
              className="min-h-[42px] px-3.5 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newSensitive}
                onChange={(e) => setNewSensitive(e.target.checked)}
                className="w-4 h-4 accent-cyan-400 rounded"
              />
              <span>Requiere confirmación antes de ejecutarse</span>
            </label>
            <button
              type="submit"
              disabled={!newLabel.trim() || !newTarget.trim()}
              className="min-h-[42px] px-4 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Añadir comando
            </button>
          </div>
        </form>
      </section>

      {/* Future Smart Device Integrations (honest roadmap) */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-2.5">
        <h2 className="text-base font-semibold text-slate-50 flex items-center gap-2">
          <Home className="w-4 h-4 text-slate-400" />
          Integraciones futuras con dispositivos inteligentes
        </h2>
        <p className="text-sm text-slate-400 leading-relaxed">
          La arquitectura de comandos está preparada para conectar en próximas versiones iluminación, sensores domésticos, calendarios o webhooks autorizados. Actualmente no hay dispositivos externos vinculados y ninguna acción sobre hardware externo está activa.
        </p>
      </section>
    </div>
  );
}
