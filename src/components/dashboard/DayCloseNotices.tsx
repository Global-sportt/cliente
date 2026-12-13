import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import {
  dayCloseNoticeKeys,
  fetchDayCloseNotices,
  type DayCloseNotice,
} from '../../api/dayCloseNotices';
import { apiMessage } from '../../api/establishments';
import { normalizeDayKey } from '../../dashboard/DayCloseNoticeRoute';
import { formatDayLabel } from '../../dashboard/venueTime';

/** Ruta del panel que muestra el cierre de una sede y una fecha. */
export function dayCloseDetailPath(
  establishmentId: string,
  date: string,
): string {
  return `/establecimientos/${encodeURIComponent(establishmentId)}/cierres/${encodeURIComponent(date)}`;
}

/**
 * Solo los avisos de la sede activa y con una fecha real.
 *
 * La API ya acota por sede y por destinatario, pero la bandeja no debe
 * depender de ello: un aviso de otra sede (o con una fecha imposible) no se
 * pinta ni se puede abrir, y el enlace se arma con la sede activa —nunca con
 * `notice.url`— para que no lleve a un destino externo.
 */
export function ownDayCloseNotices(
  notices: readonly DayCloseNotice[],
  establishmentId: string,
): DayCloseNotice[] {
  return notices.filter((notice) => {
    if (notice.establishmentId !== establishmentId) return false;
    return normalizeDayKey(notice.date) !== null;
  });
}

/** Recibido el …: el instante de creación en la zona de la sede. */
function formatReceivedAt(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(instant));
}

interface Props {
  establishmentId: string | null;
  timeZone: string | null;
  /** `day:close` en la sede: la API exige esa clave para listar los avisos. */
  canReadNotices: boolean;
  /** `shift:read` en la sede: el detalle del cierre vive en Operación. */
  canOpenShiftDetail: boolean;
}

/**
 * Cierres de día que la API ya entregó al usuario autenticado.
 *
 * Es una sección independiente de los avisos de reserva: si la consulta falla
 * o la membresía no tiene `day:close`, la bandeja de reservas sigue igual y
 * solo este bloque queda vacío. La consulta exige `day:close` —la misma clave
 * que protege el endpoint— y el enlace al detalle exige además `shift:read`:
 * sin esa clave se ven los montos del cierre, pero no se ofrece navegar al
 * turno. El enlace se arma con la sede activa y la fecha, sin usar `notice.url`.
 */
export function DayCloseNotices({
  establishmentId,
  timeZone,
  canReadNotices,
  canOpenShiftDetail,
}: Props) {
  const enabled = Boolean(establishmentId && canReadNotices);
  const listKey = dayCloseNoticeKeys.list(establishmentId ?? 'none');

  const notices = useQuery({
    queryKey: listKey,
    queryFn: () => fetchDayCloseNotices(establishmentId!),
    enabled,
    retry: shouldRetry,
  });

  if (!enabled) return null;

  const items = ownDayCloseNotices(notices.data ?? [], establishmentId!);

  return (
    <section className="dash-dayclose" aria-labelledby="day-close-title">
      <h3 id="day-close-title">Cierres del día</h3>
      <p className="dash-dayclose-hint">
        Cierres de caja que la API entregó a tu usuario en esta sede. Ábrelos
        para revisar la operación del día.
      </p>

      {notices.isPending ? (
        <p className="dash-empty">Cargando los cierres…</p>
      ) : null}

      {notices.isError ? (
        <div className="dash-empty">
          <p>{apiMessage(notices.error)}</p>
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={() => void notices.refetch()}
          >
            Reintentar cierres
          </button>
        </div>
      ) : null}

      {notices.isSuccess && items.length === 0 ? (
        <p className="dash-empty">
          No hay cierres de día para esta sede. La API los envía al Dueño al
          cerrar la caja.
        </p>
      ) : null}

      {items.length > 0 ? (
        <p className="dash-dayclose-summary" data-testid="day-close-summary">
          {items.length === 1
            ? '1 cierre recibido'
            : `${items.length} cierres recibidos`}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="dash-notice-list">
          {items.map((notice) => {
            const day = normalizeDayKey(notice.date)!;
            return (
              <li key={notice.id} className="dash-dayclose-item">
                <div className="dash-dayclose-body">
                  <strong>{notice.title}</strong>
                  <span className="dash-dayclose-date">
                    {formatDayLabel(day)}
                    {timeZone
                      ? ` · recibido el ${formatReceivedAt(notice.createdAt, timeZone)}`
                      : null}
                  </span>
                  <p className="dash-dayclose-text">{notice.body}</p>
                </div>
                {canOpenShiftDetail ? (
                  <Link
                    className="button button-ghost button-compact"
                    to={dayCloseDetailPath(establishmentId!, day)}
                    aria-label={`Ver el cierre del ${formatDayLabel(day)}`}
                  >
                    Ver cierre del día
                  </Link>
                ) : (
                  <span className="dash-dayclose-nolink">
                    Necesitas el permiso shift:read para abrir el turno de este
                    día.
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
