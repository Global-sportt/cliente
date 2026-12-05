import type { ReactNode } from 'react';
import { useModalFocus } from '../useModalFocus';

/**
 * Diálogo compartido de las pantallas de contenido. Usa el hook de foco del
 * panel (Tab contenido, Escape y restauración al disparador).
 */
export function ContentDialog({
  open,
  labelledBy,
  onClose,
  children,
}: {
  open: boolean;
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useModalFocus<HTMLDivElement>({
    onEscape: onClose,
    active: open,
  });

  if (!open) return null;

  return (
    <div
      className="dash-modal content-dialog-scrim"
      role="presentation"
      onClick={onClose}
    >
      <div
        ref={ref}
        className="dash-modal-card content-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        onClick={(event) => event.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
