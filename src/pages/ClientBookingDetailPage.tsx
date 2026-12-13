import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  bookingKeys,
  fetchMyBooking,
  type BookingStatus,
} from '../api/bookings';
import { shouldRetry } from '../api/client';
import { apiMessage } from '../api/establishments';
import { Alert } from '../components/Alert';
import {
  PAYMENT_METHOD_LABEL,
  STATUS_LABEL,
} from '../dashboard/bookingView';
import { isActiveBookingStatus } from '../dashboard/chatView';
import { formatMinor } from '../dashboard/model';
import { formatClock } from '../dashboard/venueTime';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PAYMENT_STATUS_LABEL: Record<
  'pending' | 'paid' | 'refunded' | 'not_required',
  string
> = {
  pending: 'Pendiente',
  paid: 'Pagado',
  refunded: 'Reembolsado',
  not_required: 'No requiere pago',
};

const TERMINAL_REASON: Partial<Record<BookingStatus, string>> = {
  cancelled: 'La reserva está cancelada',
  completed: 'La reserva ya se completó',
  expired: 'La reserva expiró',
  no_show: 'La reserva quedó como no asistió',
};

/** Detalle de una reserva propia con el acceso al hilo general de la sede. */
export function ClientBookingDetailPage() {
  const { bookingId = '' } = useParams<{ bookingId: string }>();
  const validId = UUID_PATTERN.test(bookingId);

  const bookingQuery = useQuery({
    queryKey: bookingKeys.detail(bookingId, 'me'),
    queryFn: () => fetchMyBooking(bookingId),
    enabled: validId,
    retry: shouldRetry,
  });

  const booking = bookingQuery.data;
  const active = booking ? isActiveBookingStatus(booking.status) : false;
  const timeZone = booking?.establishment?.timezone ?? 'America/Bogota';
  const paymentStatus = booking?.paymentStatus;

  return (
    <div className="app-shell">
      <main className="app-main chat-page">
        <header className="chat-page-head">
          <div>
            <p className="eyebrow">Tu reserva</p>
            <h1>
              {booking ? `Reserva ${booking.publicCode}` : 'Detalle de reserva'}
            </h1>
            <p>
              Cancha, fecha, horario, estado y pago. Si la reserva está activa
              puedes hablar con el administrador de la sede.
            </p>
          </div>
          <Link className="header-link" to="/cuenta/reservas">
            Mis reservas
          </Link>
        </header>

        {!validId ? (
          <p className="dash-form-error">Falta un id de reserva válido en la URL.</p>
        ) : null}

        {bookingQuery.isPending && validId ? (
          <p className="dash-empty">Cargando tu reserva…</p>
        ) : null}

        {bookingQuery.isError ? (
          <div className="dash-empty">
            <Alert error={bookingQuery.error} />
            <p>{apiMessage(bookingQuery.error)}</p>
          </div>
        ) : null}

        {booking ? (
          <section className="panel" aria-label="Datos de la reserva">
            <dl className="detail-list">
              <div>
                <dt>Sede</dt>
                <dd>{booking.establishment?.name ?? 'Sede de la reserva'}</dd>
              </div>
              <div>
                <dt>Cancha</dt>
                <dd>{booking.space?.name ?? 'Cancha'}</dd>
              </div>
              <div>
                <dt>Fecha</dt>
                <dd>
                  {new Intl.DateTimeFormat('es-CO', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    timeZone,
                  }).format(new Date(booking.startsAt))}
                </dd>
              </div>
              <div>
                <dt>Horario</dt>
                <dd>
                  {formatClock(booking.startsAt, timeZone)} –{' '}
                  {formatClock(booking.endsAt, timeZone)}
                </dd>
              </div>
              <div>
                <dt>Estado</dt>
                <dd>{STATUS_LABEL[booking.status] ?? booking.status}</dd>
              </div>
              <div>
                <dt>Pago</dt>
                <dd>
                  {PAYMENT_METHOD_LABEL[booking.paymentMethod] ?? booking.paymentMethod}
                  {paymentStatus ? ` · ${PAYMENT_STATUS_LABEL[paymentStatus]}` : ''}
                  {` · ${formatMinor(booking.totalMinor)}`}
                </dd>
              </div>
            </dl>

            <div className="chat-booking-actions">
              {active ? (
                <Link
                  className="button button-primary"
                  to={`/cuenta/chat/${booking.establishmentId}`}
                >
                  Hablar con el administrador
                </Link>
              ) : (
                <p className="chat-readonly" role="status">
                  {TERMINAL_REASON[booking.status]
                    ? `${TERMINAL_REASON[booking.status]}: el hilo de la sede queda en solo lectura. El historial sigue visible.`
                    : `La reserva está ${
                        STATUS_LABEL[booking.status]
                      }: el hilo de la sede queda en solo lectura. El historial sigue visible.`}
                </p>
              )}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}
