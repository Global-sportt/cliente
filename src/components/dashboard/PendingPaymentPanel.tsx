import { useEffect, useMemo, useState } from 'react';
import type { Booking } from '../../api/venue';
import { formatNationalIdDisplay } from '../../dashboard/playerIdentity';
import type { BookingView } from '../../dashboard/bookingView';
import { digitsOnly } from '../../lib/checkoutFieldValidation';
import {
  canSendPaymentLinkEmail,
  paymentLinkEmailNextAllowedAt,
} from '../../lib/paymentLinkEmailCooldown';
import {
  canSendPaymentReminder,
  formatReminderCooldownLabel,
  paymentReminderNextAllowedAt,
} from '../../lib/paymentReminderCooldown';

export function PendingPaymentPanel({
  cedula,
  onCedulaChange,
  results,
  onRequestSendReminder,
  onRequestSendPaymentLinkEmail,
  rawById,
  sendingBookingId,
  sendingEmailBookingIds,
  timeZone,
}: {
  cedula: string;
  onCedulaChange: (value: string) => void;
  results: BookingView[];
  onRequestSendReminder: (booking: Booking, view: BookingView) => void;
  onRequestSendPaymentLinkEmail?: (booking: Booking, view: BookingView) => void;
  rawById: Map<string, Booking>;
  sendingBookingId?: string | null;
  sendingEmailBookingIds?: ReadonlySet<string>;
  timeZone: string;
}) {
  const [now, setNow] = useState(() => Date.now());

  // Un solo reloj compartido: despierta cuando vence el primer cooldown.
  const deadlines = useMemo(
    () =>
      results.flatMap((reservation) => {
        const raw = rawById.get(reservation.id);
        const reminder = paymentReminderNextAllowedAt(raw?.lastPaymentReminderAt ?? null);
        const email = paymentLinkEmailNextAllowedAt(raw?.lastPaymentLinkEmailAt ?? null);
        return [reminder?.getTime(), email?.getTime()].filter(
          (value): value is number => typeof value === 'number',
        );
      }),
    [results, rawById],
  );

  useEffect(() => {
    const next = deadlines.filter((deadline) => deadline > now).sort((a, b) => a - b)[0];
    if (!next) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.max(next - Date.now() + 50, 0),
    );
    return () => window.clearTimeout(timer);
  }, [deadlines, now]);

  return (
    <section className="dash-card dash-pending-pay" aria-labelledby="pending-pay-title">
      <div className="dash-card-head">
        <div>
          <h2 id="pending-pay-title">Por cobrar</h2>
          <p>
            Listado automático de reservas con pago pendiente. Filtra por cédula si lo necesitas y
            envía recordatorio push (máximo uno cada 4 horas por reserva).
          </p>
        </div>
      </div>
      <label className="dash-pending-pay-filter">
        <span>Cédula del jugador</span>
        <input
          type="text"
          inputMode="numeric"
          value={cedula}
          onChange={(event) => onCedulaChange(digitsOnly(event.target.value, 12))}
          placeholder="Ej. 1000123456"
          autoComplete="off"
        />
      </label>
      {cedula.trim().length > 0 && results.length === 0 && (
        <p className="dash-empty">No hay reservas pendientes de pago para esa cédula.</p>
      )}
      {!cedula.trim() && results.length > 0 && (
        <p className="dash-pending-pay-hint">
          Mostrando {results.length} reserva{results.length === 1 ? '' : 's'} por cobrar. Escribe una
          cédula para acotar la lista.
        </p>
      )}
      <ul className="dash-bookings dash-pending-pay-list">
        {results.map((reservation) => {
          const raw = rawById.get(reservation.id);
          const doc = formatNationalIdDisplay(raw?.playerId ?? '');
          const canSend = canSendPaymentReminder(raw?.lastPaymentReminderAt, now);
          const nextAt = paymentReminderNextAllowedAt(raw?.lastPaymentReminderAt ?? null);
          const cooldownLabel =
            !canSend && nextAt ? formatReminderCooldownLabel(nextAt, timeZone) : null;
          const sending = Boolean(raw && sendingBookingId === raw.id);
          const canEmail = canSendPaymentLinkEmail(raw?.lastPaymentLinkEmailAt, now);
          const emailNextAt = paymentLinkEmailNextAllowedAt(raw?.lastPaymentLinkEmailAt ?? null);
          const emailCooldownLabel =
            !canEmail && emailNextAt ? formatReminderCooldownLabel(emailNextAt, timeZone) : null;
          const sendingEmail = Boolean(raw && sendingEmailBookingIds?.has(raw.id));

          return (
            <li key={reservation.id}>
              <div className="dash-pending-pay-row">
                <span className={`dash-sport dash-sport-${reservation.sport}`} aria-hidden="true" />
                <div className="dash-pending-pay-copy">
                  <strong>{reservation.court}</strong>
                  <small className="dash-booking-when">{reservation.when}</small>
                  <small className="dash-booking-code">
                    {reservation.publicCode}
                    {doc ? ` · CC ${doc}` : ''}
                  </small>
                  <span className="dash-pending-pay-client">{reservation.client}</span>
                  {cooldownLabel && (
                    <small className="dash-pending-pay-cooldown">
                      Podrás reenviar push a las {cooldownLabel}
                    </small>
                  )}
                  {emailCooldownLabel && (
                    <small className="dash-pending-pay-cooldown">
                      Podrás reenviar correo a las {emailCooldownLabel}
                    </small>
                  )}
                </div>
                <div className="dash-pending-pay-actions">
                  {onRequestSendPaymentLinkEmail ? (
                    <button
                      type="button"
                      className="dash-ghost-btn"
                      disabled={!raw || !canEmail || sendingEmail}
                      onClick={() => raw && onRequestSendPaymentLinkEmail(raw, reservation)}
                    >
                      {sendingEmail ? 'Enviando…' : 'Enlace por correo'}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="dash-lime dash-lime-compact"
                    disabled={!raw || !canSend || sending}
                    onClick={() => raw && onRequestSendReminder(raw, reservation)}
                  >
                    {sending ? 'Enviando…' : 'Recordatorio push'}
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}