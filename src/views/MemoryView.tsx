import { useState } from 'react';
import { Check, Download, MessageSquare, Shield, Trash2 } from 'lucide-react';
import { storage } from '../services/storage';
import type { Conversation, UserPreferences } from '../types/jarvis';

interface MemoryViewProps {
  preferences: UserPreferences;
  onSavePreferences: (next: UserPreferences) => void;
  workContext: string;
  onSaveWorkContext: (ctx: string) => void;
  conversations: Conversation[];
  onOpenConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onRequestClearAllData: () => void;
}

export function MemoryView({
  preferences,
  onSavePreferences,
  workContext,
  onSaveWorkContext,
  conversations,
  onOpenConversation,
  onDeleteConversation,
  onRequestClearAllData,
}: MemoryViewProps) {
  const [draftPrefs, setDraftPrefs] = useState(preferences);
  const [draftContext, setDraftContext] = useState(workContext);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = () => {
    onSavePreferences(draftPrefs);
    onSaveWorkContext(draftContext);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleExport = () => {
    const data = storage.exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jarvis-memoria-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-50">Memoria y privacidad</h1>
        <p className="text-sm text-slate-400 mt-1">
          Personaliza cómo responde JARVIS, gestiona tu contexto de trabajo y controla tus datos locales
        </p>
      </div>

      {/* Preferences & Work Context */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-50">Preferencias del usuario</h2>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[42px] px-5 rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300 font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : null}
            {savedNotice ? 'Guardado' : 'Guardar cambios'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Cómo prefieres que te llame</span>
            <input
              type="text"
              value={draftPrefs.name}
              onChange={(e) => setDraftPrefs({ ...draftPrefs, name: e.target.value })}
              placeholder="Ej: Alex"
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
            />
          </label>

          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Tono de respuesta</span>
            <select
              value={draftPrefs.tone}
              onChange={(e) =>
                setDraftPrefs({
                  ...draftPrefs,
                  tone: e.target.value as UserPreferences['tone'],
                })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
            >
              <option value="profesional">Profesional</option>
              <option value="cercano">Cercano</option>
              <option value="tecnico">Técnico</option>
              <option value="conciso">Conciso</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs text-slate-300">
            <span>Extensión preferida</span>
            <select
              value={draftPrefs.responseLength}
              onChange={(e) =>
                setDraftPrefs({
                  ...draftPrefs,
                  responseLength: e.target.value as UserPreferences['responseLength'],
                })
              }
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100"
            >
              <option value="breve">Breve</option>
              <option value="equilibrada">Equilibrada</option>
              <option value="detallada">Detallada</option>
            </select>
          </label>
        </div>

        <label className="block space-y-1.5 text-xs text-slate-300">
          <span>Contexto de trabajo persistente</span>
          <textarea
            rows={4}
            maxLength={2000}
            value={draftContext}
            onChange={(e) => setDraftContext(e.target.value)}
            placeholder="Ej: Desarrollo aplicaciones Android con Kotlin y apps web con React/TypeScript. Prefiero ejemplos con buenas prácticas y explicaciones directas."
            className="w-full p-4 rounded-xl bg-[#040a18] border border-sky-400/20 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <span className="block text-[11px] text-slate-500 tabular-nums">
            {draftContext.length} / 2000 caracteres
          </span>
        </label>
      </section>

      {/* Privacy Controls */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-50 flex items-center gap-2">
          <Shield className="w-4 h-4 text-cyan-300" />
          Controles de privacidad
        </h2>
        <div className="space-y-3">
          <label className="flex items-start justify-between gap-4 cursor-pointer">
            <div>
              <p className="text-sm font-medium text-slate-100">Guardar historial de conversaciones</p>
              <p className="text-xs text-slate-400">
                Almacena tus chats únicamente en este navegador (localStorage).
              </p>
            </div>
            <input
              type="checkbox"
              checked={draftPrefs.saveHistory}
              onChange={(e) => {
                const next = { ...draftPrefs, saveHistory: e.target.checked };
                setDraftPrefs(next);
                onSavePreferences(next);
              }}
              className="mt-1 w-4 h-4 accent-cyan-400 rounded shrink-0"
            />
          </label>
          <label className="flex items-start justify-between gap-4 cursor-pointer pt-2 border-t border-sky-400/10">
            <div>
              <p className="text-sm font-medium text-slate-100">Usar memoria en consultas a Gemini</p>
              <p className="text-xs text-slate-400">
                Incluye tus preferencias y contexto de trabajo al conversar con JARVIS.
              </p>
            </div>
            <input
              type="checkbox"
              checked={draftPrefs.injectMemory}
              onChange={(e) => {
                const next = { ...draftPrefs, injectMemory: e.target.checked };
                setDraftPrefs(next);
                onSavePreferences(next);
              }}
              className="mt-1 w-4 h-4 accent-cyan-400 rounded shrink-0"
            />
          </label>
        </div>

        <p className="text-xs text-slate-500 pt-2 border-t border-sky-400/10 leading-relaxed">
          Almacenamiento actual: memoria local del dispositivo. Si deseas sincronizar entre dispositivos y añadir cuentas de usuario, la arquitectura está lista para integrar Firebase Authentication y Cloud Firestore.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[42px] px-4 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800/70 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Exportar copia JSON
          </button>
          <button
            type="button"
            onClick={onRequestClearAllData}
            className="min-h-[42px] px-4 rounded-xl border border-rose-500/35 bg-rose-950/35 text-rose-200 hover:bg-rose-950/60 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            Eliminar todos los datos
          </button>
        </div>
      </section>

      {/* Saved Conversations */}
      <section className="jarvis-panel rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-50">Conversaciones almacenadas</h2>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {conversations.length} total
          </span>
        </div>

        {conversations.length === 0 ? (
          <p className="text-sm text-slate-500 py-3">
            No tienes conversaciones guardadas en memoria.
          </p>
        ) : (
          <div className="divide-y divide-sky-400/10 rounded-xl border border-sky-400/12 overflow-hidden">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className="px-4 py-3 bg-[#040a18]/65 flex items-center justify-between gap-3"
              >
                <button
                  type="button"
                  onClick={() => onOpenConversation(conv.id)}
                  className="flex items-center gap-3 text-left flex-1 min-w-0 cursor-pointer group"
                >
                  <MessageSquare className="w-4 h-4 text-cyan-300 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100 group-hover:text-cyan-200 truncate">
                      {conv.title || 'Sin título'}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {conv.messages.length} mensajes · Actualizado{' '}
                      {new Date(conv.updatedAt).toLocaleDateString('es-ES')}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteConversation(conv.id)}
                  aria-label="Eliminar conversación"
                  className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
