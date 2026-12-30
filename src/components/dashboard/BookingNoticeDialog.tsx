import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  approveBookingNotice,
  bookingNoticeKeys,
  denyBookingNotice,
  type BookingNotice,
} from '../../api/bookingNotices';
import { bookingKeys } from '../../api/bookings';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import { resolveEstablishmentBooking } from '../../api/resolveBooking';
import { venueKeys, type Booking } from '../../api/venue';
import { usePermissions } from '../../auth/usePermissions';
import {
  PAYMENT_METHOD_LABEL,
  STATUS_LABEL,
} from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import { formatSchedule } from '../../dashboard/venueTime';
import { useToast } from '../ToastProvider';
import { useModalFocus } from './useModalFocus';

/**
 * Vista del aviso con las dos acciones del portal: aprobar (`booking:confirm`)
 * y denegar (`booking:cancel`). El estado de la reserva decide qué se puede
 * hacer; la API sigue siendo la autoridad y devuelve 403 o 409 si no aplica.
 */
export function BookingNoticeDialog({
  notice,
  establishmentId,
  timeZone,
  onClose,
}: {
  notice: BookingNotice;
  establishmentId: string;
  timeZone: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const navigate = useNavigate();
  const permissions = usePermissions(establishmentId);

  const bookingQuery = useQuery({
    queryKey: bookingKeys.detail(notice.bookingId, establishmentId),
    queryFn: () => resolveEstablishmentBooking(establishmentId, notice.bookingId),
    retry: shouldRetry,
  });

  const finish = async (updated: Booking, message: string) => {
    queryClient.setQueryData(
      bookingKeys.detail(notice.bookingId, establishmentId),
      updated,
    );
    toast.success(message);
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: bookingNoticeKeys.list(establishmentId),
      }),
      queryClient.invalidateQueries({
        queryKey: venueKeys.bookings(establishmentId),
      }),
      // Denegar libera la franja: la agenda cacheada no comparte la clave de
      // reservas, así que se invalida por su prefijo.
      queryClient.invalidateQueries({
        queryKey: ['agenda', establishmentId],
      }),
    ]);
    onClose();
  };

  const approve = useMutation({
    mutationFn: () => approveBookingNotice(establishmentId, notice.bookingId),
    onSuccess: (updated) => finish(updated, 'Reserva confirmada y aviso atendido.'),
  });

  const deny = useMutation({
    mutationFn: () => denyBookingNotice(establishmentId, notice.bookingId),
    onSuccess: (updated) =>
      finish(updated, 'Reserva denegada; el horario volvió a quedar libre.'),
  });

  const busy = approve.isPending || deny.isPending;
  const cardRef = useModalFocus<HTMLDivElement>({
    onEscape: onClose,
    blocked: busy,
  });

  const booking = bookingQuery.data;
  const schedule = formatSchedule(notice.startsAt, notice.endsAt, timeZone);
  const received = new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(notice.createdAt));

  const canConfirm = permissions.requirePermission('booking:confirm', {
    scope: 'tenant',
  });
  const canCancel = permissions.requirePermission('booking:cancel', {
    scope: 'tenant',
  });

  const canApprove = booking?.status === 'pending_payment' && canConfirm;
  const canDeny =
    (booking?.status === 'pending_payment' || booking?.status === 'confirmed') &&
    canCancel;
  const actionable =
    booking?.status === 'pending_payment' || booking?.status === 'confirmed';
  const error = approve.error ?? deny.error ?? bookingQuery.error;

  return (
    <div
      className="dash-modal"
      role="presentation"
      onClick={busy ? undefined : onClose}
    >
      <div
        ref={cardRef}
        className="dash-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-notice-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dash-modal-body">
          <header>
            <div>
              <p>
                Aviso de reserva ·{' '}
                {notice.kind === 'cancelled' ? 'Cancelación' : 'Nueva'} ·{' '}
                {notice.bookingPublicCode}
              </p>
              <h2 id="booking-notice-title">{notice.space.name}</h2>
              <p className="dash-reservation-when">{schedule.schedule}</p>
            </div>
            <button
              type="button"
              aria-label="Cerrar"
              onClick={onClose}
              disabled={busy}
            >
              ×
            </button>
          </header>

          {booking ? (
            <span
              className={
                booking.status === 'confirmed'
                  ? 'dash-pill dash-pill-ok'
                  : 'dash-pill'
              }
            >
              {STATUS_LABEL[booking.status]}
            </span>
          ) : null}

          <dl>
            <div>
              <dt>Quién reservó</dt>
              <dd>{notice.client.displayName?.trim() || 'Jugador'}</dd>
            </div>
            <div>
              <dt>Valor</dt>
              <dd>{formatMinor(notice.totalMinor, notice.currency)}</dd>
            </div>
            <div>
              <dt>Tipo de pago</dt>
              <dd>{PAYMENT_METHOD_LABEL[notice.paymentMethod]}</dd>
            </div>
            <div>
              <dt>Recibido</dt>
              <dd>{received}</dd>
            </div>
          </dl>

          {bookingQuery.isPending ? (
            <p className="dash-empty">Consultando el estado de la reserva…</p>
          ) : null}

          {bookingQuery.isError ? (
            <div className="dash-empty">
              <p>{apiMessage(bookingQuery.error)}</p>
              <button
                className="button button-ghost button-compact"
                type="button"
                onClick={() => void bookingQuery.refetch()}
              >
                Reintentar
              </button>
            </div>
          ) : null}

          {booking ? (
            <section
              className="dash-notice-detail-actions"
              aria-label="Acciones de la reserva"
            >
              <button
                type="button"
                className="button button-ghost button-compact"
                onClick={async () => {
                  onClose();
                  try {
                    await navigate(
                      `/panel/reservas?reserva=${encodeURIComponent(notice.bookingId)}`,
                    );
                  } catch {
                    // Si el router rechaza la navegación (guard o loader con
                    // error) el usuario se queda en el panel: se le avisa en
                    // lugar de perder la acción en silencio.
                    toast.error(
                      'No pudimos abrir la reserva. Intenta de nuevo desde la lista de reservas.',
                    );
                  }
                }}
              >
                Ver reserva
              </button>
              {canApprove ? (
                <button
                  type="button"
                  className="dash-status-btn dash-status-btn--confirm"
                  disabled={busy}
                  onClick={() => approve.mutate()}
                >
                  {approve.isPending ? 'Aprobando…' : 'Aprobar reserva'}
                </button>
              ) : null}
              {canDeny ? (
                <button
                  type="button"
                  className="dash-status-btn dash-status-btn--cancel"
                  disabled={busy}
                  onClick={() => deny.mutate()}
                >
                  {deny.isPending ? 'Denegando…' : 'Denegar reserva'}
                </button>
              ) : null}
              {!canApprove && !canDeny ? (
                <p className="dash-notice-hint">
                  {actionable
                    ? 'Tu grupo no puede aprobar ni denegar esta reserva.'
                    : 'La reserva ya no admite aprobar ni denegar.'}
                </p>
              ) : null}
            </section>
          ) : null}

          {error ? <p className="dash-form-error">{apiMessage(error)}</p> : null}
        </div>
      </div>
    </div>
  );
}
