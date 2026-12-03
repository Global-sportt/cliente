import type { Booking } from '../../api/venue';
import { formatNationalIdDisplay } from '../../dashboard/playerIdentity';
import type { BookingView } from '../../dashboard/bookingView';
import { digitsOnly } from '../../lib/checkoutFieldValidation';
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
  rawById,
  sendingBookingId,
  timeZone,
}: {
  cedula: string;
  onCedulaChange: (value: string) => void;
  results: BookingView[];
  onRequestSendReminder: (booking: Booking, view: BookingView) => void;
  rawById: Map<string, Booking>;
  sendingBookingId?: string | null;
  timeZone: string;
}) {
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
          const canSend = canSendPaymentReminder(raw?.lastPaymentReminderAt);
          const nextAt = paymentReminderNextAllowedAt(raw?.lastPaymentReminderAt ?? null);
          const cooldownLabel =
            !canSend && nextAt ? formatReminderCooldownLabel(nextAt, timeZone) : null;
          const sending = Boolean(raw && sendingBookingId === raw.id);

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
                      Podrás reenviar a las {cooldownLabel}
                    </small>
                  )}
                </div>
                <button
                  type="button"
                  className="dash-lime dash-lime-compact"
                  disabled={!raw || !canSend || sending}
                  onClick={() => raw && onRequestSendReminder(raw, reservation)}
                >
                  {sending ? 'Enviando…' : 'Recordatorio push'}
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}