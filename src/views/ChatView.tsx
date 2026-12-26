import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  History,
  Mic,
  Plus,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { SafeMarkdown } from '../components/SafeMarkdown';
import type { Conversation } from '../types/jarvis';

interface ChatViewProps {
  conversations: Conversation[];
  activeConversationId: string;
  isGenerating: boolean;
  streamingText: string;
  error: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => void;
  onRequestClearActive: () => void;
  onSendMessage: (text: string) => void;
  onStopGenerating: () => void;
  onSwitchToVoice: () => void;
  onSpeakMessage: (text: string) => void;
}

export function ChatView({
  conversations,
  activeConversationId,
  isGenerating,
  streamingText,
  error,
  onSelectConversation,
  onNewConversation,
  onDeleteConversation,
  onRequestClearActive,
  onSendMessage,
  onStopGenerating,
  onSwitchToVoice,
  onSpeakMessage,
}: ChatViewProps) {
  const [input, setInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const active = conversations.find((c) => c.id === activeConversationId) ?? null;
  const messages = active?.messages ?? [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, streamingText, isGenerating]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = input.trim();
    if (!cleaned || isGenerating) return;
    setInput('');
    onSendMessage(cleaned);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="h-[calc(100dvh-118px)] lg:h-[calc(100dvh-28px)] max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-3 sm:py-4 flex gap-4 relative">
      {/* History Sidebar (desktop) / Drawer (mobile) */}
      <aside
        className={`${
          historyOpen
            ? 'fixed inset-y-0 left-0 z-40 w-72 flex shadow-2xl'
            : 'hidden lg:flex w-64 shrink-0'
        } flex-col jarvis-panel-strong lg:rounded-2xl overflow-hidden`}
      >
        <div className="p-3.5 border-b border-sky-400/15 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">Historial</h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                onNewConversation();
                setHistoryOpen(false);
              }}
              aria-label="Nueva conversación"
              className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-cyan-300 hover:bg-cyan-500/15 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(false)}
              aria-label="Cerrar historial"
              className="lg:hidden min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 leading-relaxed">
              Aún no hay conversaciones guardadas.
            </p>
          ) : (
            conversations.map((conv) => {
              const isSelected = conv.id === activeConversationId;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                    isSelected
                      ? 'bg-cyan-500/14 border border-cyan-400/25'
                      : 'border border-transparent hover:bg-slate-800/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      setHistoryOpen(false);
                    }}
                    className="flex-1 text-left min-w-0 cursor-pointer py-0.5"
                  >
                    <p
                      className={`text-xs font-medium truncate ${
                        isSelected ? 'text-cyan-100' : 'text-slate-200'
                      }`}
                    >
                      {conv.title || 'Nueva conversación'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {conv.messages.length} msgs ·{' '}
                      {new Date(conv.updatedAt).toLocaleDateString('es-ES', {
                        day: '2-digit',
                        month: 'short',
                      })}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteConversation(conv.id)}
                    aria-label="Eliminar conversación"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </aside>

      {historyOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
          onClick={() => setHistoryOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main Chat Container */}
      <section className="flex-1 flex flex-col jarvis-panel rounded-2xl overflow-hidden min-w-0">
        {/* Chat Header */}
        <div className="px-4 py-3 border-b border-sky-400/14 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Ver historial"
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl border border-slate-700/70 flex items-center justify-center text-slate-300 hover:text-cyan-200 cursor-pointer shrink-0"
            >
              <History className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-slate-50 truncate">
                {active?.title || 'JARVIS Texto'}
              </h1>
              <p className="text-xs text-slate-400 truncate">
                Contexto activo · Respuestas con Gemini
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSwitchToVoice}
              className="min-h-[40px] px-3 rounded-xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Mic className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Voz</span>
            </button>
            <button
              type="button"
              onClick={onNewConversation}
              className="min-h-[40px] px-3 rounded-xl border border-slate-700/80 text-slate-200 hover:bg-slate-800/70 text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nueva</span>
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                onClick={onRequestClearActive}
                aria-label="Limpiar conversación"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-slate-700/80 text-slate-400 hover:text-rose-300 hover:border-rose-400/30 inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
          {messages.length === 0 && !isGenerating ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10 max-w-md mx-auto">
              <h2 className="text-xl font-semibold text-slate-100">
                ¿En qué te ayudo hoy?
              </h2>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Pregúntame sobre programación, redacción, análisis, ideas o cualquier tema complejo. Mantendré el contexto de esta conversación.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                {[
                  'Explícame async/await en TypeScript',
                  'Redacta un correo profesional breve',
                  'Dame 5 ideas de proyectos Android',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => onSendMessage(suggestion)}
                    className="px-3.5 py-2 rounded-xl text-xs text-slate-200 border border-sky-400/20 bg-slate-900/60 hover:border-cyan-400/40 hover:text-cyan-200 transition-colors cursor-pointer"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                    msg.role === 'user'
                      ? 'bg-blue-600/28 border border-sky-400/30 text-slate-50'
                      : msg.error
                        ? 'bg-rose-950/45 border border-rose-500/35 text-rose-100'
                        : 'bg-[#061024]/90 border border-sky-400/14 text-slate-100'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-[15px] leading-relaxed whitespace-pre-wrap">
                      {msg.text}
                    </p>
                  ) : (
                    <SafeMarkdown text={msg.text} />
                  )}
                </div>

                <div className="mt-1.5 px-1 flex items-center gap-3 text-[11px] text-slate-500 tabular-nums">
                  <span>
                    {msg.role === 'user' ? 'Tú' : 'JARVIS'} · {formatTime(msg.timestamp)}
                    {msg.viaVoice ? ' · Voz' : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(msg.id, msg.text)}
                    className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3 h-3 text-cyan-300" />
                        <span className="text-cyan-300">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar</span>
                      </>
                    )}
                  </button>
                  {msg.role === 'assistant' && !msg.error && (
                    <button
                      type="button"
                      onClick={() => onSpeakMessage(msg.text)}
                      className="inline-flex items-center gap-1 hover:text-cyan-300 transition-colors cursor-pointer"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>Escuchar</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}

          {isGenerating && (
            <div className="flex flex-col items-start">
              <div className="max-w-[92%] sm:max-w-[82%] rounded-2xl px-4 py-3 bg-[#061024]/90 border border-cyan-400/25 text-slate-100">
                {streamingText ? (
                  <SafeMarkdown text={streamingText} />
                ) : (
                  <p className="text-sm text-cyan-200 font-mono">
                    JARVIS está analizando tu consulta...
                  </p>
                )}
              </div>
            </div>
          )}

          {error && !isGenerating && (
            <div className="rounded-xl px-4 py-3 bg-rose-950/45 border border-rose-500/35 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div ref={endRef} />
        </div>

        {/* Input Composer */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-sky-400/14 bg-[#040a18]/75 shrink-0"
        >
          <div className="flex items-end gap-2.5">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Escribe tu mensaje para JARVIS..."
              className="flex-1 min-h-[48px] max-h-36 resize-none px-4 py-3 rounded-xl bg-[#071226] border border-sky-400/20 text-[15px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60 transition-colors"
            />
            {isGenerating ? (
              <button
                type="button"
                onClick={onStopGenerating}
                className="min-h-[48px] min-w-[48px] px-4 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 hover:bg-rose-500/30 inline-flex items-center justify-center gap-1.5 text-sm font-medium transition-colors cursor-pointer shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
                <span className="hidden sm:inline">Detener</span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Enviar mensaje"
                className="min-h-[48px] min-w-[48px] px-4 rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center justify-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Enviar</span>
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}
