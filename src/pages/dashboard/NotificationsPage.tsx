import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  bookingNoticeKeys,
  fetchBookingNotices,
  markBookingNoticeRead,
  type BookingNotice,
} from '../../api/bookingNotices';
import { shouldRetry } from '../../api/client';
import { currentSessionScope } from '../../api/sessionScope';
import { dayCloseNoticeKeys } from '../../api/dayCloseNotices';
import { apiMessage } from '../../api/establishments';
import { BookingNoticeDialog } from '../../components/dashboard/BookingNoticeDialog';
import { DayCloseNotices } from '../../components/dashboard/DayCloseNotices';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { useToast } from '../../components/ToastProvider';
import { usePermissions } from '../../auth/usePermissions';
import {
  PAYMENT_METHOD_LABEL,
  STATUS_LABEL,
} from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import { useVenueData } from '../../dashboard/useVenueData';
import { formatSchedule } from '../../dashboard/venueTime';

// Una confirmación de lectura prevalece sobre los fallos de cualquier otro
// intento en vuelo, incluso si la bandeja se desmontó y volvió a abrirse.
type ReadGroup = { pending: number; confirmed: boolean; latest: symbol };
const readAttempts = new WeakMap<QueryClient, Map<string, ReadGroup>>();

function beginRead(client: QueryClient, venueId: string, noticeId: string) {
  const attempts = readAttempts.get(client) ?? new Map<string, ReadGroup>();
  readAttempts.set(client, attempts);
  const session = currentSessionScope();
  const key = JSON.stringify([session, venueId, noticeId]);
  const token = Symbol();
  const group = attempts.get(key) ?? { pending: 0, confirmed: false, latest: token };
  group.pending += 1;
  group.latest = token;
  attempts.set(key, group);
  return (success: boolean) => {
    group.pending -= 1;
    if (!group.pending) attempts.delete(key);
    if (currentSessionScope() !== session || group.confirmed) return false;
    if (success) group.confirmed = true;
    return success || group.latest === token;
  };
}

export function NotificationsPage() {
  const data = useVenueData();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [selected, setSelected] = useState<BookingNotice | null>(null);
  const [readFailedId, setReadFailedId] = useState<string | null>(null);
  const listKey = bookingNoticeKeys.list(data.establishmentId ?? 'none');

  // Un aviso pertenece a una sede: al cambiarla, el diálogo anterior deja de
  // ser válido aunque el componente siga montado. El fallo de marcado se
  // conserva: el aviso sigue sin leer y se puede reintentar al volver.
  useEffect(() => {
    setSelected(null);
  }, [data.establishmentId]);

  /**
   * El leído se persiste en la API al abrir (`recipient.readAt`). Se pinta en
   * la lista antes de la respuesta para que el indicador cambie sin esperar y
   * se restituye si la API falla: un error de red no puede dejar un aviso como
   * leído. La sede viaja en las variables para que el estado optimista y su
   * restitución caigan siempre en la lista donde se abrió el aviso, aunque el
   * dueño cambie de sede con la petición en vuelo.
   */
  const markRead = useMutation({
    mutationFn: (input: { notice: BookingNotice; establishmentId: string }) =>
      markBookingNoticeRead(input.establishmentId, input.notice.id),
    onMutate: (input) => {
      const key = bookingNoticeKeys.list(input.establishmentId);
      // El rollback guarda solo el `readAt` de este aviso: no se apila la
      // lista completa, que puede ser la de otra sesión o haber cambiado con
      // un refetch mientras la marca viajaba.
      const previousReadAt =
        queryClient
          .getQueryData<BookingNotice[]>(key)
          ?.find((item) => item.id === input.notice.id)?.recipient.readAt ??
        null;
      const readAt = new Date().toISOString();
      setReadFailedId(null);
      queryClient.setQueryData<BookingNotice[]>(key, (current) =>
        current?.map((item) =>
          item.id === input.notice.id
            ? {
                ...item,
                recipient: { ...item.recipient, readAt },
              }
            : item,
        ),
      );
      return {
        key,
        noticeId: input.notice.id,
        previousReadAt,
        optimisticReadAt: readAt,
        finish: beginRead(queryClient, input.establishmentId, input.notice.id),
      };
    },
    onSuccess: (receipt, input, context) => {
      // El leído pertenece a la sesión que lo marcó: una respuesta que llega
      // tras cambiar de cuenta no se escribe en la caché nueva.
      if (!context?.finish(true)) return;
      setReadFailedId((id) => (id === input.notice.id ? null : id));
      queryClient.setQueryData<BookingNotice[]>(
        bookingNoticeKeys.list(input.establishmentId),
        (current) =>
          current?.map((item) =>
            item.id === input.notice.id
              ? {
                  ...item,
                  recipient: { ...item.recipient, readAt: receipt.readAt },
                }
              : item,
          ),
      );
    },
    onError: (error, input, context) => {
      // Tras un cambio de sesión la caché ya no es la del aviso: revertir ahí
      // insertaría una lista vieja bajo otra cuenta.
      if (!context?.finish(false)) return;
      queryClient.setQueryData<BookingNotice[]>(context.key, (current) =>
        current?.map((item) =>
          item.id === context.noticeId && item.recipient.readAt === context.optimisticReadAt
            ? {
                ...item,
                recipient: { ...item.recipient, readAt: context.previousReadAt },
              }
            : item,
        ),
      );
      setReadFailedId(input.notice.id);
      toast.error(apiMessage(error));
    },
  });

  const retryRead = (notice: BookingNotice) => {
    markRead.mutate({ notice, establishmentId: notice.establishmentId });
  };

  const openNotice = (notice: BookingNotice) => {
    // Se marca al abrir, no al recibir: el historial no se borra y el aviso
    // sigue visible aunque la sede apague la notificación al Dueño.
    if (!notice.recipient.readAt) {
      retryRead(notice);
    }
    setSelected(notice);
  };

  const notices = useQuery({
    queryKey: listKey,
    queryFn: () => fetchBookingNotices(data.establishmentId!),
    enabled: Boolean(data.establishmentId),
    retry: shouldRetry,
  });

  // Los cierres son un bloque aparte: su permiso (`day:close`, el mismo que
  // exige la API) y sus fallos no tocan la lectura de reservas de esta
  // bandeja. El enlace al turno pide además `shift:read`.
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const canReadDayCloseNotices = permissions.requirePermission('day:close', {
    scope: 'tenant',
  });
  const canOpenShiftDetail = permissions.requirePermission('shift:read', {
    scope: 'tenant',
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
    if (data.establishmentId) {
      void queryClient.invalidateQueries({
        queryKey: dayCloseNoticeKeys.list(data.establishmentId),
      });
    }
  };

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Notificaciones</h2>
          <p>
            Avisos internos de tu sede: cierres de caja y reservas por revisar.
            Abre un aviso para ver el cierre del día o la reserva.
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

      <DayCloseNotices
        establishmentId={data.establishmentId}
        timeZone={data.timeZone}
        canReadNotices={canReadDayCloseNotices}
        canOpenShiftDetail={canOpenShiftDetail}
      />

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
            const kind = notice.kind;
            const title =
              kind === 'cancelled' ? 'Reserva cancelada' : 'Reserva nueva';
            // `recipient.readAt` es la fuente definitiva: lo persiste la API al
            // abrir el aviso y no cambia al repetir la marca.
            const unread = !notice.recipient.readAt;
            const schedule = formatSchedule(
              notice.startsAt,
              notice.endsAt,
              timeZone!,
            );

            return (
              <li key={notice.id} className="dash-notice-item">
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
                      {formatMinor(notice.totalMinor, notice.currency)}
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
                {readFailedId === notice.id ? (
                  <div className="dash-notice-retry" role="alert">
                    <p>No pudimos marcar el aviso como leído.</p>
                    <button
                      type="button"
                      className="button button-ghost button-compact"
                      disabled={markRead.isPending}
                      onClick={() => retryRead(notice)}
                    >
                      Reintentar marcado
                    </button>
                  </div>
                ) : null}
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
