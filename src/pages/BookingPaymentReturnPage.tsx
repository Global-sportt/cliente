import { useQuery } from '@tanstack/react-query';
import { Link, useLocation, useParams } from 'react-router-dom';
import { bookingKeys } from '../api/bookings';
import { ApiError, shouldRetry } from '../api/client';
import { apiMessage } from '../api/establishments';
import { resolveBookingForPayment } from '../api/resolveBooking';
import { useOptionalAuth } from '../auth/AuthProvider';
import { STATUS_LABEL } from '../dashboard/bookingView';
import {
  isBookingId,
  paymentReturnCopy,
  paymentReturnState,
  retryPaymentPath,
} from '../lib/paymentReturn';

/**
 * Destino de retorno tras el checkout (`WEB_APP_URL/reservas/:id` en la API).
 *
 * El estado (pagado, pendiente o fallido) sale siempre de la API; el id de la
 * URL solo se acepta como UUID y los enlaces internos se arman con él, nunca
 * con parámetros que traiga la pasarela.
 */
export function BookingPaymentReturnPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const validId = isBookingId(bookingId);
  const location = useLocation();
  const auth = useOptionalAuth();
  const authLoading = auth?.status === 'loading';
  // Fuera del proveedor (pruebas de la página) se conserva el comportamiento
  // anterior; con proveedor, no se consulta la API hasta saber si hay sesión.
  const sessionReady = auth === null || auth.status === 'authenticated';
  const needsSession = auth !== null && !sessionReady && !authLoading;

  const bookingQuery = useQuery({
    queryKey: bookingKeys.detail(bookingId ?? '', null),
    queryFn: () => resolveBookingForPayment(bookingId!),
    enabled: validId && sessionReady,
    retry: shouldRetry,
    refetchInterval: (query) =>
      query.state.data?.status === 'pending_payment' ? 3_000 : false,
  });

  const booking = bookingQuery.data;
  const state = booking ? paymentReturnState(booking) : null;
  const copy = state ? paymentReturnCopy(state) : null;
  const paymentPath = retryPaymentPath(booking?.id ?? bookingId);
  // Un 5xx del gateway no debe llegar al cliente como "Internal Server Error".
  const lookupError = bookingQuery.error;
  const lookupServerError = lookupError instanceof ApiError && lookupError.status >= 500;
  const lookupMessage = lookupServerError
    ? 'No pudimos comprobar el estado de tu reserva. Inténtalo de nuevo en unos segundos.'
    : apiMessage(lookupError);

  return (
    <div className="app-shell">
      <main className="app-main">
        <section className="panel dash-payment-return">
          <h1>{copy?.title ?? 'Estado de tu reserva'}</h1>

          {authLoading && <p className="dash-empty">Comprobando tu sesión…</p>}

          {needsSession && (
            <>
              <p className="dash-form-error">
                Necesitas iniciar sesión con el jugador dueño de la reserva para comprobar el pago.
              </p>
              <Link
                className="button-primary"
                to="/login"
                state={{ from: location.pathname }}
              >
                Iniciar sesión
              </Link>
            </>
          )}

          {!authLoading && !needsSession && !validId && (
            <p className="dash-form-error">Falta un id de reserva válido en la URL.</p>
          )}

          {!authLoading && !needsSession && validId && bookingQuery.isPending && (
            <p className="dash-empty">Comprobando tu reserva…</p>
          )}

          {!authLoading && !needsSession && validId && bookingQuery.isError && (
            <>
              <p className="dash-form-error">{lookupMessage}</p>
              {!lookupServerError && <p>No encontramos esa reserva.</p>}
            </>
          )}

          {!authLoading && !needsSession && booking && copy && (
            <>
              <p role={copy.tone === 'warning' ? 'alert' : 'status'}>{copy.message}</p>
              <p>
                Reserva <strong>{booking.publicCode}</strong> —{' '}
                <strong>{STATUS_LABEL[booking.status] ?? booking.status}</strong>.
              </p>

              {state === 'pending' && paymentPath && (
                <Link className="button-primary" to={paymentPath}>
                  Reintentar pago
                </Link>
              )}

              {(state === 'paid' || state === 'pending') && paymentPath && (
                <Link className="header-link" to={paymentPath}>
                  Gestionar pago
                </Link>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
