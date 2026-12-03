import { useEffect, useId, useMemo } from 'react';
import type { BookingView } from '../../dashboard/bookingView';
import {
  DEFAULT_PAYMENT_REMINDER_TEMPLATE,
  PAYMENT_REMINDER_MESSAGE_MAX_LEN,
  PAYMENT_REMINDER_VARIABLES,
  renderPaymentReminderMessage,
} from '../../lib/paymentReminderMessage';

export function PaymentReminderConfirmModal({
  reservation,
  establishmentName,
  messageTemplate,
  onTemplateChange,
  pending,
  saveDefaultPending,
  onClose,
  onSaveDefault,
  onConfirm,
}: {
  reservation: BookingView;
  establishmentName: string;
  messageTemplate: string;
  onTemplateChange: (value: string) => void;
  pending?: boolean;
  saveDefaultPending?: boolean;
  onClose: () => void;
  onSaveDefault: () => void;
  onConfirm: () => void;
}) {
  const fieldId = useId();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending && !saveDefaultPending) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose, pending, saveDefaultPending]);

  const renderedMessage = useMemo(
    () =>
      renderPaymentReminderMessage(messageTemplate.trim() || DEFAULT_PAYMENT_REMINDER_TEMPLATE, {
        codigo: reservation.publicCode,
        cancha: reservation.court,
        sede: establishmentName,
        fecha: reservation.schedule,
        monto: reservation.priceLabel,
      }),
    [messageTemplate, reservation, establishmentName],
  );

  const busy = pending || saveDefaultPending;

  return (
    <div className="dash-modal" role="presentation" onClick={busy ? undefined : onClose}>
      <div
        className="dash-modal-card dash-reminder-confirm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reminder-confirm-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-body dash-reminder-confirm-body">
          <header>
            <div>
              <p>Recordatorio push · {reservation.publicCode}</p>
              <h2 id="reminder-confirm-title">Mensaje del recordatorio</h2>
              <p className="dash-reminder-confirm-sub">
                {reservation.client} · {reservation.court} · {reservation.when}
              </p>
            </div>
            <button type="button" aria-label="Cerrar" disabled={busy} onClick={onClose}>
              ×
            </button>
          </header>

          <div className="dash-reminder-vars" aria-label="Variables disponibles">
            {PAYMENT_REMINDER_VARIABLES.map((token) => (
              <code key={token}>{token}</code>
            ))}
          </div>

          <label className="dash-reminder-template-field" htmlFor={fieldId}>
            <span>Plantilla (editable)</span>
            <textarea
              id={fieldId}
              value={messageTemplate}
              maxLength={PAYMENT_REMINDER_MESSAGE_MAX_LEN}
              rows={5}
              disabled={busy}
              onChange={(event) => onTemplateChange(event.target.value)}
              placeholder={DEFAULT_PAYMENT_REMINDER_TEMPLATE}
            />
          </label>

          <p className="dash-reminder-charcount dash-reminder-charcount--modal">
            {messageTemplate.length}/{PAYMENT_REMINDER_MESSAGE_MAX_LEN}
          </p>

          <p className="dash-reminder-confirm-lead">Vista previa para esta reserva:</p>
          <div className="dash-reminder-confirm-message" aria-live="polite">
            {renderedMessage}
          </div>

          <p className="dash-reminder-confirm-note">
            Máximo un envío cada 4 horas por reserva. Puedes guardar el texto como predeterminado para
            la sede.
          </p>

          <div className="dash-reminder-confirm-actions">
            <button
              type="button"
              className="dash-ghost-btn"
              disabled={busy}
              onClick={() => onTemplateChange(DEFAULT_PAYMENT_REMINDER_TEMPLATE)}
            >
              Restaurar predeterminado
            </button>
            <button
              type="button"
              className="dash-ghost-btn"
              disabled={busy}
              onClick={onSaveDefault}
            >
              {saveDefaultPending ? 'Guardando…' : 'Guardar como predeterminado'}
            </button>
            <button type="button" className="dash-ghost-btn" disabled={busy} onClick={onClose}>
              Cancelar
            </button>
            <button type="button" className="dash-lime" disabled={busy} onClick={onConfirm}>
              {pending ? 'Enviando…' : 'Enviar recordatorio push'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function buildRenderedPaymentReminder(
  template: string,
  reservation: BookingView,
  establishmentName: string,
  priceLabel: string,
): string {
  return renderPaymentReminderMessage(template.trim() || DEFAULT_PAYMENT_REMINDER_TEMPLATE, {
    codigo: reservation.publicCode,
    cancha: reservation.court,
    sede: establishmentName,
    fecha: reservation.schedule,
    monto: priceLabel,
  });
}