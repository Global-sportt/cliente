import { useMemo, useState } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  fetchMyBookings,
  myBookingKeys,
  type Booking,
} from '../api/bookings';
import { shouldRetry } from '../api/client';
import { apiMessage } from '../api/establishments';
import { Alert } from '../components/Alert';
import { STATUS_LABEL } from '../dashboard/bookingView';
import { isActiveBookingStatus } from '../dashboard/chatView';
import { dedupeBookingsById } from '../dashboard/bookingList';
import { formatMinor } from '../dashboard/model';
import { formatSchedule } from '../dashboard/venueTime';

/** Página del contrato `GET /me/bookings` (cursor). */
const PAGE_SIZE = 20;

/**
 * Reservas propias del cliente y acceso al detalle de cada una.
 *
 * El contrato pagina por cursor: se piden páginas conforme el jugador las
 * necesita en vez de cortar el historial en la primera (antes se mostraban solo
 * las primeras 50 sin forma de ver el resto).
 */
export function ClientBookingsPage() {
  const [onlyActive, setOnlyActive] = useState(true);
  const bookingsQuery = useInfiniteQuery({
    queryKey: myBookingKeys.list({ limit: PAGE_SIZE }),
    queryFn: ({ pageParam }) =>
      fetchMyBookings({
        limit: PAGE_SIZE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    retry: shouldRetry,
  });

  const bookings = useMemo(
    () =>
      dedupeBookingsById(
        bookingsQuery.data?.pages.flatMap((page) => page.items) ?? [],
      ),
    [bookingsQuery.data],
  );
  const visible = onlyActive
    ? bookings.filter((booking) => isActiveBookingStatus(booking.status))
    : bookings;

  return (
    <div className="app-shell">
      <main className="app-main chat-page">
        <header className="chat-page-head">
          <div>
            <p className="eyebrow">Tu cuenta</p>
            <h1>Mis reservas</h1>
            <p>
              Abre una reserva para ver cancha, fecha, horario, estado y pago.
              En las reservas activas puedes hablar con el administrador.
            </p>
          </div>
          <Link className="header-link" to="/cuenta">
            Volver a mi cuenta
          </Link>
        </header>

        <div className="chat-page-actions">
          <label className="chat-filter">
            <input
              type="checkbox"
              checked={onlyActive}
              onChange={(event) => setOnlyActive(event.target.checked)}
            />
            Solo reservas activas
          </label>
          <button
            className="button button-ghost button-compact"
            type="button"
            disabled={bookingsQuery.isFetching}
            onClick={() => void bookingsQuery.refetch()}
          >
            {bookingsQuery.isFetching ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>

        {bookingsQuery.isPending ? (
          <p className="dash-empty">Cargando tus reservas…</p>
        ) : null}

        {bookingsQuery.isError ? (
          <div className="dash-empty">
            <Alert error={bookingsQuery.error} />
            <p>{apiMessage(bookingsQuery.error)}</p>
          </div>
        ) : null}

        {bookingsQuery.isSuccess && visible.length === 0 ? (
          <p className="dash-empty">
            {onlyActive
              ? bookingsQuery.hasNextPage
                ? 'No hay reservas activas en lo cargado. Carga más para seguir buscando.'
                : 'No tienes reservas activas. Desmarca el filtro para ver el historial.'
              : 'Todavía no tienes reservas.'}
          </p>
        ) : null}

        {visible.length > 0 ? (
          <ul className="chat-booking-list">
            {visible.map((booking) => (
              <BookingRow key={booking.id} booking={booking} />
            ))}
          </ul>
        ) : null}

        {bookingsQuery.hasNextPage ? (
          <div className="chat-page-actions">
            <button
              className="button button-ghost button-compact"
              type="button"
              disabled={bookingsQuery.isFetchingNextPage}
              onClick={() => void bookingsQuery.fetchNextPage()}
            >
              {bookingsQuery.isFetchingNextPage ? 'Cargando más…' : 'Cargar más reservas'}
            </button>
          </div>
        ) : null}
      </main>
    </div>
  );
}

function BookingRow({ booking }: { booking: Booking }) {
  const timeZone = booking.establishment?.timezone ?? 'America/Bogota';
  const schedule = formatSchedule(booking.startsAt, booking.endsAt, timeZone);
  const active = isActiveBookingStatus(booking.status);

  return (
    <li>
      <Link className="chat-booking-card" to={`/cuenta/reservas/${booking.id}`}>
        <span className="chat-booking-main">
          <strong>{booking.space?.name ?? 'Reserva'}</strong>
          <span>{booking.establishment?.name ?? 'Sede de la reserva'}</span>
          <span>{schedule.schedule}</span>
        </span>
        <span className="chat-booking-side">
          <span className={`chat-status chat-status-${booking.status}`}>
            {STATUS_LABEL[booking.status] ?? booking.status}
          </span>
          <span>{formatMinor(booking.totalMinor)}</span>
          <span className="chat-booking-link">
            {active ? 'Hablar con el administrador' : 'Ver detalle'}
          </span>
        </span>
      </Link>
    </li>
  );
}
