import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  bookingNoticeKeys,
  fetchBookingNotices,
  type BookingNotice,
} from '../../api/bookingNotices';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import { useAuth } from '../../auth/AuthProvider';
import { BookingNoticeDialog } from '../../components/dashboard/BookingNoticeDialog';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import {
  PAYMENT_METHOD_LABEL,
  STATUS_LABEL,
} from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import {
  markNoticeRead,
  noticeReadSnapshot,
  readNoticeIds,
  subscribeNoticeRead,
} from '../../dashboard/noticeReadState';
import { useVenueData } from '../../dashboard/useVenueData';
import { formatSchedule } from '../../dashboard/venueTime';

export function NotificationsPage() {
  const data = useVenueData();
  const { user } = useAuth();
  const readVersion = useSyncExternalStore(
    subscribeNoticeRead,
    noticeReadSnapshot,
    noticeReadSnapshot,
  );
  const readIds = useMemo(
    () => readNoticeIds(data.establishmentId, user?.id),
    [data.establishmentId, user?.id, readVersion],
  );
  const [selected, setSelected] = useState<BookingNotice | null>(null);

  // Un aviso pertenece a una sede: al cambiarla, el diálogo anterior deja de
  // ser válido aunque el componente siga montado.
  useEffect(() => {
    setSelected(null);
  }, [data.establishmentId]);

  const openNotice = (notice: BookingNotice) => {
    // Se marca al abrir, no al recibir: el historial no se borra y el aviso
    // sigue visible aunque la sede apague la notificación al Dueño.
    markNoticeRead(data.establishmentId, user?.id, notice.id);
    setSelected(notice);
  };

  const notices = useQuery({
    queryKey: bookingNoticeKeys.list(data.establishmentId ?? 'none'),
    queryFn: () => fetchBookingNotices(data.establishmentId!),
    enabled: Boolean(data.establishmentId),
    retry: shouldRetry,
  });

  const statusByBooking = new Map(
    (data.bookings.data ?? []).map((booking) => [booking.id, booking.status]),
  );
  const timeZone = data.timeZone;
  const canRenderList = Boolean(data.establishmentId && timeZone);
  const refreshing = notices.isFetching || data.bookings.isFetching;

  const refresh = () => {
    void notices.refetch();
    void data.bookings.refetch();
  };

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Notificaciones</h2>
          <p>
            Avisos internos de reservas de tu sede. Ábrelos para revisar la
            reserva y aprobarla o denegarla.
          </p>
        </div>
        <div className="dash-notice-head-actions">
          <VenueSwitch />
          <button
            className="dash-status-btn"
            type="button"
            disabled={!data.establishmentId || refreshing}
            onClick={refresh}
          >
            {refreshing ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </header>

      {data.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}

      {!data.pendingEstablishments && !data.establishmentId ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {data.establishmentId && data.detail.isPending ? (
        <p className="dash-empty">Cargando la sede…</p>
      ) : null}

      {data.detail.isError ? (
        <p className="dash-empty">{apiMessage(data.detail.error)}</p>
      ) : null}

      {canRenderList && notices.isPending ? (
        <p className="dash-empty">Cargando avisos…</p>
      ) : null}

      {canRenderList && notices.isError ? (
        <div className="dash-empty">
          <p>{apiMessage(notices.error)}</p>
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={() => void notices.refetch()}
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {canRenderList &&
      notices.isSuccess &&
      notices.data.length === 0 ? (
        <p className="dash-empty">
          No hay avisos de reservas para esta sede. Los avisos llegan al
          Administrador y, si la sede lo activa, al Dueño.
        </p>
      ) : null}

      {canRenderList && notices.isSuccess && notices.data.length > 0 ? (
        <ul className="dash-notice-list">
          {/* El listado es el historial que devuelve la API: no se filtra por
              el estado actual de la reserva ni por la opción de notificar al
              Dueño. Un aviso de una reserva ya cancelada o de una sede que
              apagó la opción sigue visible. */}
          {notices.data.map((notice) => {
            const status = statusByBooking.get(notice.bookingId);
            const kind = notice.kind ?? 'created';
            const title =
              kind === 'cancelled' ? 'Reserva cancelada' : 'Reserva nueva';
            // `readAt` es la fuente definitiva cuando la API la publique; el
            // estado local cubre el contrato actual, que aún no la devuelve.
            const unread = !readIds.has(notice.id) && !notice.recipient.readAt;
            const schedule = formatSchedule(
              notice.startsAt,
              notice.endsAt,
              timeZone!,
            );

            return (
              <li key={notice.id}>
                <button
                  type="button"
                  className={`dash-notice${unread ? ' is-unread' : ''}`}
                  aria-label={`${unread ? 'Aviso sin leer: ' : ''}${title} · ${notice.space.name}`}
                  onClick={() => openNotice(notice)}
                >
                  <span className="dash-notice-icon" aria-hidden="true">
                    <BellGlyph />
                  </span>
                  <span className="dash-notice-body">
                    <strong>
                      {title} · {notice.space.name}
                    </strong>
                    <span>{schedule.schedule}</span>
                    <span>
                      {notice.client.displayName?.trim() || 'Jugador'} ·{' '}
                      {notice.bookingPublicCode} ·{' '}
                      {formatMinor(notice.totalMinor)}
                    </span>
                  </span>
                  <span className="dash-notice-side">
                    {unread ? (
                      <span className="dash-pill dash-pill-ok">Nuevo</span>
                    ) : null}
                    {status ? (
                      <span
                        className={
                          status === 'confirmed'
                            ? 'dash-pill dash-pill-ok'
                            : 'dash-pill'
                        }
                      >
                        {STATUS_LABEL[status]}
                      </span>
                    ) : null}
                    <small>{PAYMENT_METHOD_LABEL[notice.paymentMethod]}</small>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {selected &&
      data.establishmentId &&
      timeZone &&
      selected.establishmentId === data.establishmentId ? (
        <BookingNoticeDialog
          notice={selected}
          establishmentId={data.establishmentId}
          timeZone={timeZone}
          onClose={() => setSelected(null)}
        />
      ) : null}
    </section>
  );
}

function BellGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2H4.5L6 16Z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  );
}
