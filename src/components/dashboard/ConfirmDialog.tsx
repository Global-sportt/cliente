import type { ReactNode } from 'react';
import { useModalFocus } from './useModalFocus';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  busy?: boolean;
  error?: string | null;
  children?: ReactNode;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Confirmación modal reutilizable. `alertdialog` + descripción enlazada,
 * foco contenido y Escape bloqueado mientras la mutación está en curso.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone = 'danger',
  busy = false,
  error,
  children,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const ref = useModalFocus<HTMLDivElement>({
    onEscape: onClose,
    active: open,
    blocked: busy,
  });

  if (!open) return null;

  return (
    <div
      className="dash-modal"
      role="presentation"
      onClick={busy ? undefined : onClose}
    >
      <div
        ref={ref}
        className="dash-modal-card dash-confirm"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-description"
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <h2 id="confirm-title">{title}</h2>
        </header>
        <div className="dash-modal-body">
          <p id="confirm-description">{description}</p>
          {children}
          {error && (
            <p className="dash-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="dash-confirm-actions">
            <button
              type="button"
              className="button button-ghost"
              onClick={onClose}
              disabled={busy}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className={
                tone === 'danger'
                  ? 'button button-primary dash-danger'
                  : 'button button-primary'
              }
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? 'Guardando…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
