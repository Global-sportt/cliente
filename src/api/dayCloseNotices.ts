import { request } from './client';

/**
 * Aviso persistente de cierre de día (`kind = day_closed`) que la API entrega
 * al destinatario autenticado de la sede. Solo llega al Dueño; el
 * Administrador no lo recibe.
 *
 * `url` es el enlace que publica la API (`/establecimientos/:id/cierres/:fecha`).
 * El panel lo reconstruye con la sede activa en vez de navegar al valor
 * recibido, para no abrir una URL ajena ni arrastrar otra sede.
 */
export interface DayCloseNotice {
  id: string;
  /** Fecha local de la sede del cierre, `YYYY-MM-DD`. */
  date: string;
  establishmentId: string;
  title: string;
  /** Resumen del cierre tal como lo emitió la API. */
  body: string;
  url: string;
  createdAt: string;
}

/** Envoltura de la API: el listado llega paginado por `items`. */
export interface DayCloseNoticeList {
  items: DayCloseNotice[];
}

export const dayCloseNoticeKeys = {
  list: (establishmentId: string) =>
    ['day-close-notices', establishmentId] as const,
};

/**
 * `GET /establishments/:establishmentId/day-close-notices?limit=50`
 *
 * La API ya filtra por destinatario (solo las entregas propias) y por sede;
 * se pide un límite explícito para que la bandeja no crezca sin control.
 */
export function fetchDayCloseNotices(
  establishmentId: string,
  limit = 50,
): Promise<DayCloseNotice[]> {
  return request<DayCloseNoticeList>(
    `/establishments/${encodeURIComponent(establishmentId)}/day-close-notices`,
    { params: { limit } },
  ).then((response) => response?.items ?? []);
}
