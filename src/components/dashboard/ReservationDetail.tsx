import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  bookingPlayerContactKeys,
  fetchBookingWithPlayerContact,
} from '../../api/bookingWithPlayerContact';
import type { Booking, BookingStatus, EstablishmentCustomer, PaymentMethod } from '../../api/venue';
import { BookingPaymentLinkField } from './BookingPaymentLinkField';
import {
  NEXT_STATUSES,
  STATUS_ACTION_CLASS,
  STATUS_ACTION_LABEL,
  type BookingView,
} from '../../dashboard/bookingView';
import {
  PAYMENT_REQUIREMENT_HINT,
  PAYMENT_REQUIREMENT_LABEL,
  nextStatusesRequiringPayment,
  paymentRequirement,
} from '../../lib/paymentRequirement';

export function ReservationDetail({
  reservation,
  onClose,
  onStatus,
  paymentReminder,
  paymentLinkEmail,
  paymentMethod,
  booking,
  customers,
  establishmentId,
  statusPending = false,
  creditAction,
}: {
  reservation: BookingView | null;
  onClose: () => void;
  onStatus?: (status: BookingStatus) => void;
  paymentMethod?: PaymentMethod;
  booking?: Pick<Booking, 'id' | 'playerId'>;
  customers?: EstablishmentCustomer[];
  establishmentId?: string | null;
  creditAction?: {
    onOpen?: () => void;
    pending?: boolean;
    disabled?: boolean;
    disabledHint?: string;
  };
  paymentReminder?: {
    onSend: () => void;
    pending?: boolean;
    disabled?: boolean;
    disabledHint?: string;
  };
  paymentLinkEmail?: {
    onSend: () => void;
    pending?: boolean;
    disabled?: boolean;
    disabledHint?: string;
  };
  statusPending?: boolean;
}) {
  const showPaymentLink = Boolean(
    reservation &&
      paymentMethod === 'card' &&
      reservation.status === 'pending_payment',
  );

  const playerContactQuery = useQuery({
    queryKey: bookingPlayerContactKeys.one(
      establishmentId ?? '',
      reservation?.id ?? '',
    ),
    queryFn: () =>
      fetchBookingWithPlayerContact(establishmentId!, reservation!.id),
    enabled: Boolean(establishmentId && reservation && showPaymentLink),
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!reservation) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [reservation, onClose]);

  if (!reservation) return null;

  const requirement = paymentRequirement({
    status: reservation.status,
    paymentMethod,
  });
  // Con tarjeta pendiente no se ofrece "Confirmar": la reserva requiere el
  // cobro aprobado por la pasarela, no un cambio de estado manual.
  const next = onStatus
    ? nextStatusesRequiringPayment(
        { status: reservation.status, paymentMethod },
        NEXT_STATUSES[reservation.status],
      )
    : [];
  const settled =
    reservation.status === 'confirmed' ||
    reservation.status === 'checked_in' ||
    reservation.status === 'completed';

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      <div
        className="dash-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reservation-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-stage" aria-hidden="true">
          <span className="dash-ball-shadow" />
          <span className="dash-ball">
            <svg viewBox="0 0 32 32">
              <circle cx="16" cy="16" r="15" fill="#b7f23a" />
              <circle cx="16" cy="16" r="15" fill="none" stroke="#76d900" strokeWidth="1" />
              <path d="M7 7.5c7 4.2 7 13 0 17.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
              <path d="M25 7.5c-7 4.2-7 13 0 17.2" fill="none" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
            </svg>
          </span>
        </div>
        <div className="dash-modal-body">
          <header>
            <div>
              <p>Detalle de la reserva · {reservation.publicCode}</p>
              <h2 id="reservation-detail-title">{reservation.court}</h2>
              <p className="dash-reservation-when">{reservation.schedule}</p>
            </div>
            <button type="button" aria-label="Cerrar" onClick={onClose}>
              ×
            </button>
          </header>
          <span className={settled ? 'dash-pill dash-pill-ok' : 'dash-pill'}>
            {reservation.statusLabel}
          </span>
          <dl>
            <div>
              <dt>Horario</dt>
              <dd>{reservation.schedule}</dd>
            </div>
            <div>
              <dt>Precio</dt>
              <dd>{reservation.priceLabel}</dd>
            </div>
            <div>
              <dt>Quién reservó</dt>
              <dd>{reservation.client}</dd>
            </div>
            {reservation.administrator && (
              <div>
                <dt>Registrada por</dt>
                <dd>{reservation.administrator}</dd>
              </div>
            )}
          </dl>
          {requirement !== 'none' ? (
            <p className="dash-reservation-payment-requirement" role="status">
              <strong>{PAYMENT_REQUIREMENT_LABEL[requirement]}</strong>{' '}
              {PAYMENT_REQUIREMENT_HINT[requirement]}
            </p>
          ) : null}
          {(showPaymentLink || (reservation.status === 'pending_payment' && paymentReminder)) && (
            <section className="dash-reservation-pay-section" aria-label="Cobro con tarjeta">
              {showPaymentLink ? (
                <BookingPaymentLinkField
                  bookingId={reservation.id}
                  publicCode={reservation.publicCode}
                  booking={booking}
                  customers={customers}
                  playerPhone={playerContactQuery.data?.playerPhone}
                  phoneState={
                    playerContactQuery.isPending
                      ? 'loading'
                      : playerContactQuery.isError
                        ? 'error'
                        : 'ready'
                  }
                  onRetryPhone={() => void playerContactQuery.refetch()}
                  emailAction={paymentLinkEmail}
                />
              ) : null}
              {reservation.status === 'pending_payment' && paymentReminder ? (
                <div className="dash-payment-reminder-action">
                  <button
                    type="button"
                    className="dash-lime dash-lime-compact"
                    disabled={paymentReminder.pending || paymentReminder.disabled}
                    onClick={paymentReminder.onSend}
                  >
                    {paymentReminder.pending ? 'Enviando recordatorio…' : 'Recordatorio push de cobro'}
                  </button>
                  {paymentReminder.disabledHint ? (
                    <p className="dash-payment-reminder-hint">{paymentReminder.disabledHint}</p>
                  ) : null}
                </div>
              ) : null}
            </section>
          )}
          {creditAction ? (
            <section
              className="dash-reservation-status-section"
              aria-label="Cuenta por cobrar"
            >
              <p className="dash-reservation-status-title">Cuenta por cobrar</p>
              {creditAction.disabled ? (
                <p className="dash-payment-reminder-hint">
                  {creditAction.disabledHint ??
                    'Solo una reserva confirmada, con check-in, completada o no-show puede abrirse como crédito.'}
                </p>
              ) : (
                <div className="dash-status-actions">
                  <button
                    type="button"
                    className="dash-status-btn"
                    disabled={creditAction.pending}
                    onClick={creditAction.onOpen}
                  >
                    {creditAction.pending
                      ? 'Abriendo crédito…'
                      : 'Abrir cuenta por cobrar'}
                  </button>
                </div>
              )}
            </section>
          ) : null}
          {next.length > 0 && (
            <section className="dash-reservation-status-section" aria-label="Cambiar estado">
              <p className="dash-reservation-status-title">Cambiar estado</p>
              <div className="dash-status-actions">
                {next.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={[
                      'dash-status-btn',
                      STATUS_ACTION_CLASS[status] ?? '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    disabled={statusPending}
                    onClick={() => onStatus?.(status)}
                  >
                    {STATUS_ACTION_LABEL[status] ?? status}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
