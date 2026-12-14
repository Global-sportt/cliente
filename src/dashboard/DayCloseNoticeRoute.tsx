import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { selectEstablishment } from '../dashboard/activeVenue';

/** Ruta del detalle donde el panel muestra el cierre de un día. */
export const DAY_CLOSE_DETAIL_PATH = '/panel/operacion';

/** `YYYY-MM-DD` real (no acepta `2026-02-31`), o `null`. */
export function normalizeDayKey(value: string | undefined): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }
  return value;
}

/**
 * Aviso de cierre de día del enlace `/establecimientos/:establishmentId/cierres/:fecha`.
 *
 * La API publica el cierre en `GET /establishments/:id/day-closes/:date`; el
 * portal no tiene una pantalla propia para la fecha, así que el aviso lleva al
 * histórico de operación con ese día. Esta ruta se monta **dentro** de
 * `PermissionRoute` con `shift:read` y la sede del parámetro, de modo que solo
 * entra quien puede leer esa sede: la sede activa del panel se ajusta a la
 * misma y el desvío nunca arrastra el identificador de otra sede.
 */
export function DayCloseNoticeRoute() {
  const { establishmentId, fecha } = useParams();
  const day = normalizeDayKey(fecha);
  const target = day
    ? `${DAY_CLOSE_DETAIL_PATH}?fecha=${encodeURIComponent(day)}`
    : DAY_CLOSE_DETAIL_PATH;

  useEffect(() => {
    if (establishmentId) selectEstablishment(establishmentId);
  }, [establishmentId]);

  return <Navigate to={target} replace />;
}
