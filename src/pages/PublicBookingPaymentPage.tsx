import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { bookingKeys } from '../api/bookings';
import { shouldRetry } from '../api/client';
import { fetchEstablishment } from '../api/establishments';
import { apiMessage } from '../api/establishments';
import { resolvePublicBookingForPayment } from '../api/resolveBooking';
import type { Booking } from '../api/venue';
import { useOptionalAuth } from '../auth/AuthProvider';
import { AuthLayout } from '../components/AuthLayout';
import { BookingPaymentModal } from '../components/dashboard/BookingPaymentModal';
import { BookingTransferInstructions } from '../components/dashboard/BookingTransferInstructions';
import { FullPageLoader } from '../components/FullPageLoader';
import { useToast } from '../components/ToastProvider';
import { STATUS_LABEL } from '../dashboard/bookingView';
import { formatMinor } from '../dashboard/model';
import { isCardPaymentSettled } from '../lib/bookingPaymentPoll';
import { formatSchedule } from '../dashboard/venueTime';
import { paymentFlowMock } from '../mocks/paymentFlow';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Pago de reserva sin panel administrador (enlace al cliente). */
export function PublicBookingPaymentPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const validId = Boolean(bookingId && UUID_PATTERN.test(bookingId));
  const toast = useToast();
  const queryClient = useQueryClient();
  const [confirmed, setConfirmed] = useState<Booking | null>(null);
  const flowMock = paymentFlowMock();
  const location = useLocation();
  const auth = useOptionalAuth();
  const authLoading = auth?.status === 'loading';
  // Fuera del proveedor (pruebas de la página) se conserva el comportamiento
  // anterior; con proveedor, no se consulta la API hasta saber si hay sesión.
  const sessionReady = auth === null || auth.status === 'authenticated';
  const needsSession = auth !== null && !sessionReady && !authLoading;

  const bookingQuery = useQuery({
    queryKey: bookingKeys.detail(bookingId ?? '', 'public'),
    queryFn: () => resolvePublicBookingForPayment(bookingId!),
    enabled: validId && sessionReady,
    retry: shouldRetry,
  });

  const booking = confirmed ?? bookingQuery.data;
  const establishmentId = booking?.establishmentId ?? null;

  const venueQuery = useQuery({
    queryKey: ['establishment', establishmentId ?? 'none'],
    queryFn: () => fetchEstablishment(establishmentId!),
    enabled: Boolean(establishmentId) && !flowMock,
    retry: shouldRetry,
  });

  const timeZone = venueQuery.data?.timezone ?? 'America/Bogota';
  const cardSettled = booking ? isCardPaymentSettled(booking) : false;
  const payable =
    booking?.status === 'pending_payment' && booking.paymentMethod === 'card' && !cardSettled;
  // La llave de transferencia solo se pide en una reserva pendiente por
  // transferencia: la API responde 409 en cualquier otro caso.
  const transferPending =
    booking?.status === 'pending_payment' && booking.paymentMethod === 'transfer';

  const handlePaid = (updated: Booking) => {
    setConfirmed(updated);
    queryClient.setQueryData(bookingKeys.detail(bookingId!, 'public'), updated);
    toast.success({
      title: 'Pago exitoso',
      message: `Tu reserva ${updated.publicCode} quedó confirmada.`,
    });
  };

  if (!validId) {
    return (
      <AuthLayout>
        <h1>Pago de reserva</h1>
        <p className="dash-form-error">El enlace no tiene un id de reserva válido.</p>
      </AuthLayout>
    );
  }

  if (authLoading) {
    return <FullPageLoader label="Comprobando tu sesión…" />;
  }

  if (needsSession) {
    return (
      <AuthLayout>
        <h1>Pago de reserva</h1>
        <p className="dash-form-error">
          Necesitas iniciar sesión con el jugador dueño de la reserva para verla y pagarla.
        </p>
        <Link
          className="header-link"
          to="/login"
          state={{ from: location.pathname }}
        >
          Iniciar sesión
        </Link>
      </AuthLayout>
    );
  }

  if (bookingQuery.isPending) {
    return <FullPageLoader label="Buscando tu reserva…" />;
  }

  if (bookingQuery.isError || !booking) {
    return (
      <AuthLayout>
        <h1>Pago de reserva</h1>
        <p className="dash-form-error">{apiMessage(bookingQuery.error)}</p>
        <p className="dash-empty">
          No encontramos esa reserva. Verifica el enlace o contacta la sede.
          {flowMock && (
            <p className="public-payment-dev-hint">
              Prueba fija (sin login):{' '}
              <Link to={`/pagar/reserva/${flowMock.MOCK_DEMO_BOOKING_ID}`}>
                /pagar/reserva/{flowMock.MOCK_DEMO_BOOKING_ID}
              </Link>{' '}
              (reserva <strong>{flowMock.MOCK_DEMO_PUBLIC_CODE}</strong>, pendiente de pago).
            </p>
          )}
        </p>
        <Link className="header-link" to="/login">
          Iniciar sesión
        </Link>
      </AuthLayout>
    );
  }

  const schedule = formatSchedule(booking.startsAt, booking.endsAt, timeZone);

  if (cardSettled) {
    return (
      <AuthLayout>
        <section className="public-payment-success" aria-labelledby="pay-ok-title">
          <h1 id="pay-ok-title">Pago exitoso</h1>
          <p>
            Tu reserva <strong>{booking.publicCode}</strong> está{' '}
            <strong>{STATUS_LABEL[booking.status]}</strong>.
          </p>
          <dl className="public-payment-summary">
            <div>
              <dt>Horario</dt>
              <dd>{schedule.schedule}</dd>
            </div>
            <div>
              <dt>Total</dt>
              <dd>{formatMinor(booking.totalMinor, booking.currency)}</dd>
            </div>
          </dl>
          <Link className="button-primary" to="/">
            Volver al inicio
          </Link>
        </section>
      </AuthLayout>
    );
  }

  if (transferPending) {
    return (
      <AuthLayout>
        <h1>Reserva {booking.publicCode}</h1>
        <p>
          Estado: <strong>{STATUS_LABEL[booking.status]}</strong> · {schedule.schedule}
        </p>
        <BookingTransferInstructions bookingId={booking.id} timeZone={timeZone} />
        <Link className="header-link" to="/">
          Volver al inicio
        </Link>
      </AuthLayout>
    );
  }

  if (!payable) {
    return (
      <AuthLayout>
        <h1>Reserva {booking.publicCode}</h1>
        <p>
          Estado: <strong>{STATUS_LABEL[booking.status]}</strong>
        </p>
        <p className="dash-empty">
          {booking.paymentMethod !== 'card'
            ? 'Esta reserva no tiene pago digital pendiente.'
            : 'No hay un pago digital pendiente para esta reserva.'}
        </p>
        <Link className="header-link" to="/">
          Volver al inicio
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <section className="public-payment-page">
        <header className="public-payment-head">
          <h1>Pago de tu reserva</h1>
          <p>
            Código <strong>{booking.publicCode}</strong> · {schedule.schedule}
          </p>
          <p className="public-payment-total">
            Total reserva: {formatMinor(booking.totalMinor, booking.currency)}
          </p>
        </header>
        <BookingPaymentModal
          variant="embedded"
          audience="player"
          establishmentId={booking.establishmentId}
          booking={booking}
          timeZone={timeZone}
          onClose={() => undefined}
          onPaid={handlePaid}
        />
      </section>
    </AuthLayout>
  );
}