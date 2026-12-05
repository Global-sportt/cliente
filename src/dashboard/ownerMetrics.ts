import type { Booking } from '../api/venue';
import { REVENUE_STATUSES } from './bookingView';
import { dateInTimeZone } from './venueTime';

/**
 * KPIs del tablero del dueño.
 *
 * El tablero suma varias sedes, así que los ingresos se agrupan por moneda:
 * dos sedes pueden facturar en monedas distintas y un total único mentiría.
 */
export interface PeriodTotals {
  reservations: number;
  incomeByCurrency: Record<string, bigint>;
}

/**
 * Reservas e ingresos de un mes local (`YYYY-MM`) en la zona horaria de la
 * sede. Cuenta todas las reservas del mes e ingresa solo las que la API
 * liquida: confirmadas, en cancha, completadas y no asistió.
 */
export function periodTotals(
  bookings: Booking[],
  timeZone: string,
  monthPrefix: string,
): PeriodTotals {
  let reservations = 0;
  const incomeByCurrency: Record<string, bigint> = {};

  for (const booking of bookings) {
    const day = dateInTimeZone(timeZone, new Date(booking.startsAt));
    if (!day.startsWith(monthPrefix)) continue;

    reservations += 1;
    if (!REVENUE_STATUSES.has(booking.status)) continue;

    const currency = booking.currency || 'COP';
    incomeByCurrency[currency] =
      (incomeByCurrency[currency] ?? 0n) + BigInt(booking.totalMinor);
  }

  return { reservations, incomeByCurrency };
}

/** Suma dos mapas de ingresos por moneda sin perder ninguna. */
export function addIncome(
  target: Record<string, bigint>,
  source: Record<string, bigint>,
): void {
  for (const [currency, amount] of Object.entries(source)) {
    target[currency] = (target[currency] ?? 0n) + amount;
  }
}

/**
 * Desplaza un mes local `YYYY-MM`. Aritmética entera para que diciembre y
 * enero no dependan de la zona horaria del navegador.
 */
export function monthPrefixShift(monthPrefix: string, months: number): string {
  const [year, month] = monthPrefix.split('-').map(Number);
  const index = year * 12 + (month - 1) + months;
  const nextYear = Math.floor(index / 12);
  const nextMonth = ((index % 12) + 12) % 12;
  return `${nextYear}-${String(nextMonth + 1).padStart(2, '0')}`;
}

/**
 * Variación porcentual entre dos periodos. Sin periodo anterior no hay
 * tendencia que mostrar: devolver 0 haría creer que no hubo cambio.
 */
export function trendPercent(
  current: number | bigint,
  previous: number | bigint,
): number | null {
  const before = Number(previous);
  const now = Number(current);
  if (!Number.isFinite(before) || !Number.isFinite(now)) return null;
  if (before <= 0) return null;
  return Math.round(((now - before) / before) * 100);
}

/** Etiqueta accesible de la variación. */
export function trendLabel(trend: number): string {
  if (trend > 0) return `Subió ${trend}% frente al mes anterior`;
  if (trend < 0) return `Bajó ${Math.abs(trend)}% frente al mes anterior`;
  return 'Sin cambios frente al mes anterior';
}
