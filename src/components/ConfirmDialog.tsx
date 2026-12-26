import { AlertTriangle, X } from 'lucide-react';
import type { PendingConfirmation } from '../types/jarvis';

interface ConfirmDialogProps {
  confirmation: PendingConfirmation | null;
  onCancel: () => void;
}

export function ConfirmDialog({ confirmation, onCancel }: ConfirmDialogProps) {
  if (!confirmation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-wake-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="jarvis-confirm-title"
    >
      <div className="w-full max-w-md rounded-2xl jarvis-panel-strong p-6 shadow-2xl shadow-cyan-950/50">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 id="jarvis-confirm-title" className="text-lg font-semibold text-slate-50">
                {confirmation.title}
              </h2>
              {confirmation.source && (
                <p className="text-xs text-slate-400 mt-0.5">{confirmation.source}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cerrar confirmación"
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-4 text-sm text-slate-300 leading-relaxed">{confirmation.description}</p>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-slate-300 border border-slate-700 hover:bg-slate-800/70 transition-colors cursor-pointer whitespace-nowrap"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              confirmation.onConfirm();
              onCancel();
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl text-sm font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            {confirmation.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
