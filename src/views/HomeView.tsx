import { useState } from 'react';
import {
  ArrowRight,
  FlaskConical,
  MessageSquare,
  Mic,
  Send,
  Sliders,
  Sparkles,
  Wrench,
  Brain,
  Smartphone,
  Hand,
} from 'lucide-react';
import { HolographicCore } from '../components/HolographicCore';
import type {
  CorePalette,
  CoreState,
  NavSection,
  ToolId,
} from '../types/jarvis';

interface HomeViewProps {
  coreState: CoreState;
  corePalette: CorePalette;
  audioLevel: number;
  userName: string;
  geminiConfigured: boolean;
  shakeEnabled: boolean;
  cameraActive: boolean;
  recentTasksCount: number;
  conversationsCount: number;
  onQuickPrompt: (prompt: string) => void;
  onNavigate: (section: NavSection) => void;
  onOpenTool: (tool: ToolId) => void;
  onActivateVoice: () => void;
  onTriggerWakeTest: () => void;
}

const STATE_LABEL: Record<CoreState, string> = {
  idle: 'En espera',
  listening: 'Escuchando',
  thinking: 'Procesando',
  speaking: 'Hablando',
  waking: 'Despertando',
};

const QUICK_PROMPTS = [
  'Explícame cómo funciona una red neuronal de forma sencilla',
  'Diseña una arquitectura limpia en TypeScript para una API REST',
  'Dame 5 ideas prácticas de automatización para mi día',
  'Resume las ventajas de usar React 19 en aplicaciones móviles',
];

export function HomeView({
  coreState,
  corePalette,
  audioLevel,
  userName,
  geminiConfigured,
  shakeEnabled,
  cameraActive,
  recentTasksCount,
  conversationsCount,
  onQuickPrompt,
  onNavigate,
  onOpenTool,
  onActivateVoice,
  onTriggerWakeTest,
}: HomeViewProps) {
  const [prompt, setPrompt] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (!cleaned) return;
    setPrompt('');
    onQuickPrompt(cleaned);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      {/* Main Hero Command Center */}
      <section className="jarvis-panel jarvis-grid-bg rounded-3xl p-6 sm:p-10 relative overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Core Focal Anchor */}
          <div className="lg:col-span-5 flex flex-col items-center justify-center">
            <HolographicCore
              state={coreState}
              palette={corePalette}
              audioLevel={audioLevel}
              size={256}
              onClick={onActivateVoice}
              ariaLabel="Activar modo voz de JARVIS AI"
            />
            <div className="mt-3 flex items-center gap-2 text-xs text-slate-300 font-mono">
              <span className="text-cyan-300">{STATE_LABEL[coreState]}</span>
              <span className="text-slate-600" aria-hidden="true">·</span>
              <span>{geminiConfigured ? 'Gemini conectado' : 'Gemini pendiente'}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Toca el núcleo para iniciar conversación por voz
            </p>
          </div>

          {/* Primary Interaction Column */}
          <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-mono text-cyan-300/90">
                Asistente inteligente multimodal
              </p>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-slate-50 leading-tight">
                {userName ? `Hola, ${userName}. ¿En qué trabajamos hoy?` : 'Hola, estoy aquí. ¿En qué puedo ayudarte?'}
              </h1>
              <p className="text-[15px] text-slate-300 leading-relaxed max-w-xl">
                Conversa por texto o voz, ejecuta herramientas impulsadas por Gemini, activa el asistente agitando tu teléfono Android o controla acciones con gestos de mano.
              </p>
            </div>

            {/* Quick Prompt Form */}
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Escribe una pregunta, código o instrucción..."
                className="flex-1 min-h-[48px] px-4 rounded-xl bg-[#040a18]/90 border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 transition-colors"
              />
              <button
                type="submit"
                disabled={!prompt.trim()}
                className="min-h-[48px] px-5 rounded-xl bg-cyan-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-cyan-300 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                Enviar
              </button>
            </form>

            {/* Primary Mode Controls */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onActivateVoice}
                className="min-h-[44px] px-4 rounded-xl border border-cyan-400/35 bg-cyan-500/12 text-cyan-200 hover:bg-cyan-500/20 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                Modo voz
              </button>
              <button
                type="button"
                onClick={() => onNavigate('chat')}
                className="min-h-[44px] px-4 rounded-xl border border-slate-700/80 bg-slate-900/50 text-slate-200 hover:bg-slate-800/70 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-4 h-4" />
                Abrir chat
              </button>
              <button
                type="button"
                onClick={onTriggerWakeTest}
                className="min-h-[44px] px-4 rounded-xl text-slate-300 hover:text-cyan-200 hover:bg-slate-800/50 text-sm font-medium inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                Probar activación
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Suggested Prompts */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-slate-400">Consultas rápidas</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {QUICK_PROMPTS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => onQuickPrompt(item)}
              className="group text-left jarvis-panel rounded-2xl px-4 py-3.5 hover:border-cyan-400/35 transition-colors flex items-center justify-between gap-3 cursor-pointer min-h-[56px]"
            >
              <span className="text-sm text-slate-200 group-hover:text-cyan-100 leading-snug">
                {item}
              </span>
              <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-300 shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
      </section>

      {/* Modules Grid */}
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-slate-400">Módulos del sistema</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('tools')}
            className="text-left jarvis-panel rounded-2xl p-5 hover:border-cyan-400/35 transition-colors flex flex-col justify-between gap-4 cursor-pointer min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/25 flex items-center justify-center">
              <Wrench className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-50">Herramientas</h3>
              <p className="text-xs text-slate-400 mt-1 tabular-nums">
                10 utilidades · {recentTasksCount} tareas pendientes
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('lab')}
            className="text-left jarvis-panel rounded-2xl p-5 hover:border-cyan-400/35 transition-colors flex flex-col justify-between gap-4 cursor-pointer min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center">
              <FlaskConical className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-50">Laboratorio</h3>
              <p className="text-xs text-slate-400 mt-1">
                Cámara · Gestos · Sensores
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('memory')}
            className="text-left jarvis-panel rounded-2xl p-5 hover:border-cyan-400/35 transition-colors flex flex-col justify-between gap-4 cursor-pointer min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center">
              <Brain className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-50">Memoria</h3>
              <p className="text-xs text-slate-400 mt-1 tabular-nums">
                {conversationsCount} conversaciones guardadas
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('control')}
            className="text-left jarvis-panel rounded-2xl p-5 hover:border-cyan-400/35 transition-colors flex flex-col justify-between gap-4 cursor-pointer min-h-[144px]"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-400/25 flex items-center justify-center">
              <Sliders className="w-5 h-5 text-blue-300" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-50">Control</h3>
              <p className="text-xs text-slate-400 mt-1">
                Accesos · Comandos · Automatización
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Active Sensors Strip + Quick Tool Access */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('control')}
          className="text-left jarvis-panel rounded-2xl px-5 py-4 hover:border-cyan-400/30 transition-colors flex items-center justify-between gap-4 cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-sky-400/20 flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100">Agitar para despertar</p>
              <p className="text-xs text-slate-400 truncate">
                {shakeEnabled ? 'Activo en primer plano' : 'Desactivado · Pulsa para configurar'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('lab')}
          className="text-left jarvis-panel rounded-2xl px-5 py-4 hover:border-cyan-400/30 transition-colors flex items-center justify-between gap-4 cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-sky-400/20 flex items-center justify-center shrink-0">
              <Hand className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100">Gestos con MediaPipe Hands</p>
              <p className="text-xs text-slate-400 truncate">
                {cameraActive ? 'Cámara activa detectando gestos' : 'Detenido · Abrir laboratorio'}
              </p>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-500 shrink-0" />
        </button>
      </section>

      {/* Direct Tool Links */}
      <section className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-400 pt-1">
        <span>Acceso directo:</span>
        <button type="button" onClick={() => onOpenTool('search')} className="hover:text-cyan-300 transition-colors cursor-pointer">
          Buscador web
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => onOpenTool('code')} className="hover:text-cyan-300 transition-colors cursor-pointer">
          Programación
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => onOpenTool('translator')} className="hover:text-cyan-300 transition-colors cursor-pointer">
          Traductor
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => onOpenTool('calculator')} className="hover:text-cyan-300 transition-colors cursor-pointer">
          Calculadora
        </button>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => onOpenTool('summarizer')} className="hover:text-cyan-300 transition-colors cursor-pointer">
          Resumidor
        </button>
      </section>
    </div>
  );
}
