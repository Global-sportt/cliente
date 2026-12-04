import { useId, useMemo, useState } from 'react';
import type { BookingView } from '../../dashboard/bookingView';
import { useModalFocus } from './useModalFocus';
import { paymentReminderTemplateSchema } from '../../lib/schemas';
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
  const [error, setError] = useState<string | null>(null);
  const busy = pending || saveDefaultPending;
  const dialogRef = useModalFocus<HTMLDivElement>({
    onEscape: onClose,
    blocked: Boolean(busy),
  });

  const validate = (): boolean => {
    const parsed = paymentReminderTemplateSchema.safeParse({ template: messageTemplate });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa el mensaje.');
      return false;
    }
    setError(null);
    return true;
  };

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

  return (
    <div className="dash-modal" role="presentation" onClick={busy ? undefined : onClose}>
      <div
        ref={dialogRef}
        tabIndex={-1}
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
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${fieldId}-error` : undefined}
              onChange={(event) => {
                setError(null);
                onTemplateChange(event.target.value);
              }}
              placeholder={DEFAULT_PAYMENT_REMINDER_TEMPLATE}
            />
          </label>

          {error ? (
            <p id={`${fieldId}-error`} className="field-error" role="alert">
              {error}
            </p>
          ) : null}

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
              onClick={() => {
                setError(null);
                onTemplateChange(DEFAULT_PAYMENT_REMINDER_TEMPLATE);
              }}
            >
              Restaurar predeterminado
            </button>
            <button
              type="button"
              className="dash-ghost-btn"
              disabled={busy}
              onClick={() => {
                if (validate()) onSaveDefault();
              }}
            >
              {saveDefaultPending ? 'Guardando…' : 'Guardar como predeterminado'}
            </button>
            <button type="button" className="dash-ghost-btn" disabled={busy} onClick={onClose}>
              Cancelar
            </button>
            <button
              type="button"
              className="dash-lime"
              disabled={busy}
              onClick={() => {
                if (validate()) onConfirm();
              }}
            >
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