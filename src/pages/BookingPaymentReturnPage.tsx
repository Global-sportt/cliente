import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { bookingKeys } from '../api/bookings';
import { shouldRetry } from '../api/client';
import { apiMessage } from '../api/establishments';
import { resolveBookingForPayment } from '../api/resolveBooking';
import { STATUS_LABEL } from '../dashboard/bookingView';
import { isCardPaymentSettled } from '../lib/bookingPaymentPoll';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Destino de retorno tras el checkout (`WEB_APP_URL/reservas/:id` en la API). */
export function BookingPaymentReturnPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const validId = Boolean(bookingId && UUID_PATTERN.test(bookingId));

  const bookingQuery = useQuery({
    queryKey: bookingKeys.detail(bookingId ?? '', null),
    queryFn: () => resolveBookingForPayment(bookingId!),
    enabled: validId,
    retry: shouldRetry,
    refetchInterval: (query) =>
      query.state.data?.status === 'pending_payment' ? 3_000 : false,
  });

  const booking = bookingQuery.data;
  const cardSettled = booking ? isCardPaymentSettled(booking) : false;
  const pendingCard =
    booking?.status === 'pending_payment' && booking.paymentMethod === 'card';

  return (
    <div className="app-shell">
      <main className="app-main">
        <section className="panel dash-payment-return">
          <h1>
            {cardSettled ? 'Pago confirmado' : pendingCard ? 'Estado de tu pago' : 'Estado de tu reserva'}
          </h1>

          {!validId && (
            <p className="dash-form-error">Falta un id de reserva válido en la URL.</p>
          )}

          {validId && bookingQuery.isPending && (
            <p className="dash-empty">Comprobando tu reserva…</p>
          )}

          {validId && bookingQuery.isError && (
            <>
              <p className="dash-form-error">{apiMessage(bookingQuery.error)}</p>
              <p>No encontramos esa reserva.</p>
            </>
          )}

          {booking && (
            <>
              {cardSettled ? (
                <p>
                  La reserva <strong>{booking.publicCode}</strong> está{' '}
                  <strong>{STATUS_LABEL[booking.status]}</strong>.
                </p>
              ) : (
                <>
                  <p>
                    Reserva <strong>{booking.publicCode}</strong> —{' '}
                    <strong>{STATUS_LABEL[booking.status] ?? booking.status}</strong>.
                  </p>
                  {pendingCard && (
                    <p>
                      Si el cobro no se completó, la reserva sigue pendiente. Puedes reintentar desde
                      el panel.
                    </p>
                  )}
                </>
              )}
            </>
          )}

          {pendingCard && booking && (
            <Link className="button-primary" to={`/pagar/reserva/${booking.id}`}>
              Reintentar pago
            </Link>
          )}
          {booking && (pendingCard || cardSettled) && (
            <Link className="header-link" to={`/pagar/reserva/${booking.id}`}>
              Gestionar pago
            </Link>
          )}
        </section>
      </main>
    </div>
  );
}