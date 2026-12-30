import { currencyExponent } from '../lib/money';
import type { MonthlyReportBooking, MonthlyReportResponse } from '../api/monthlyReport';
import type { BookingStatus, PaymentMethod } from '../api/bookings';
import { PAYMENT_METHOD_LABEL, STATUS_LABEL } from './bookingView';
import type { MovementRow, RecaudoSummary } from './exportMovements';

/** Importe en unidades menores serializado por la API; `0n` si viene raro. */
export function minorValue(value: string | null | undefined): bigint {
  if (!value) return 0n;
  try {
    return BigInt(value);
  } catch {
    return 0n;
  }
}

/**
 * Total recaudado tal como lo calculó el servidor: las no canceladas por método
 * y las canceladas aparte. El portal solo convierte a unidades mayores para
 * pintar; nunca vuelve a sumar la lista.
 */
export function recaudoSummaryFromReport(
  summary: MonthlyReportResponse['summary'],
  currency = 'COP',
): RecaudoSummary {
  const toMajor = (minor: string): number =>
    Number(minorValue(minor)) / 10 ** currencyExponent(currency);
  const { nonCancelled, cancelled } = summary;

  return {
    total: toMajor(nonCancelled.amountMinor),
    revenueCount: nonCancelled.count,
    cash: toMajor(nonCancelled.byPaymentMethod.cash.amountMinor),
    cashCount: nonCancelled.byPaymentMethod.cash.count,
    transfer: toMajor(nonCancelled.byPaymentMethod.transfer.amountMinor),
    transferCount: nonCancelled.byPaymentMethod.transfer.count,
    card: toMajor(nonCancelled.byPaymentMethod.card.amountMinor),
    cardCount: nonCancelled.byPaymentMethod.card.count,
    cancelled: toMajor(cancelled.amountMinor),
    cancelledCount: cancelled.count,
  };
}

export interface RecaudoListFilters {
  paymentMethod?: PaymentMethod;
  status?: BookingStatus;
}

/**
 * Filtros de la lista. Se aplican sobre las reservas que ya devolvió el
 * servidor: el resumen mensual no se altera con ellos.
 */
export function filterReportBookings(
  bookings: readonly MonthlyReportBooking[],
  filters: RecaudoListFilters,
): MonthlyReportBooking[] {
  return bookings.filter((booking) => {
    if (filters.paymentMethod && booking.paymentMethod !== filters.paymentMethod) {
      return false;
    }
    if (filters.status && booking.status !== filters.status) return false;
    return true;
  });
}

export interface LoyalCustomer {
  customerId: string;
  displayName: string | null;
  email: string;
  bookingsCount: number;
  /** Suma del valor final no cancelado, en unidades menores. */
  totalMinor: bigint;
  lastStartsAt: string;
}

/**
 * «Clientes fieles» a partir de las reservas del mes: descarta las canceladas,
 * agrupa por cliente y acumula el valor final enviado por la API. Ordena por
 * cantidad, luego por valor, y desempata por id para ser estable.
 *
 * El acumulado es dinero de una sola moneda: se suman solo las reservas de la
 * moneda del informe (`period.currency`), igual que hace la API. Una reserva
 * histórica en otra moneda sigue en el listado con su propia moneda, pero no
 * entra en un total que se rotula con la de la sede.
 */
export function loyalCustomers(
  bookings: readonly MonthlyReportBooking[],
  currency: string,
  limit = 10,
): LoyalCustomer[] {
  const byCustomer = new Map<string, LoyalCustomer>();

  for (const booking of bookings) {
    if (booking.status === 'cancelled') continue;
    if (booking.currency !== currency) continue;
    const amount = minorValue(booking.finalMinor);
    const current = byCustomer.get(booking.customer.id);

    if (!current) {
      byCustomer.set(booking.customer.id, {
        customerId: booking.customer.id,
        displayName: booking.customer.displayName?.trim() || null,
        email: booking.customer.email,
        bookingsCount: 1,
        totalMinor: amount,
        lastStartsAt: booking.startsAt,
      });
      continue;
    }

    current.bookingsCount += 1;
    current.totalMinor += amount;
    if (new Date(booking.startsAt).getTime() > new Date(current.lastStartsAt).getTime()) {
      current.lastStartsAt = booking.startsAt;
      if (!current.displayName && booking.customer.displayName?.trim()) {
        current.displayName = booking.customer.displayName.trim();
      }
    }
  }

  return [...byCustomer.values()]
    .sort((left, right) => {
      if (right.bookingsCount !== left.bookingsCount) {
        return right.bookingsCount - left.bookingsCount;
      }
      if (right.totalMinor !== left.totalMinor) {
        return right.totalMinor > left.totalMinor ? 1 : -1;
      }
      return left.customerId.localeCompare(right.customerId);
    })
    .slice(0, limit);
}

/** Nombre visible del cliente; la API puede no tener perfil. */
export function customerLabel(
  customer: Pick<MonthlyReportBooking['customer'], 'displayName' | 'email'>,
): string {
  return customer.displayName?.trim() || customer.email || 'Cliente del establecimiento';
}

/** Filas del Excel con los campos tal cual los entrega el reporte. */
export function reportMovementRows(
  bookings: readonly MonthlyReportBooking[],
): MovementRow[] {
  return [...bookings]
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt))
    .map((booking) => ({
      date: booking.date,
      time: booking.startTime,
      endTime: booking.endTime,
      schedule: `${booking.startTime} – ${booking.endTime}`,
      court: booking.space.name,
      client: customerLabel(booking.customer),
      status: STATUS_LABEL[booking.status],
      payment: PAYMENT_METHOD_LABEL[booking.paymentMethod],
      statusCode: booking.status,
      paymentMethod: booking.paymentMethod,
      amount: Number(minorValue(booking.finalMinor)) / 10 ** currencyExponent(booking.currency),
      // El reporte mensual trae el descuento de cada reserva: el importe
      // original (`baseMinor`) se conserva para el export y el detalle.
      discount:
        Number(minorValue(booking.discountMinor)) / 10 ** currencyExponent(booking.currency),
      baseAmount:
        (Number(minorValue(booking.finalMinor)) + Number(minorValue(booking.discountMinor))) /
        10 ** currencyExponent(booking.currency),
      currency: booking.currency,
      code: booking.publicCode,
    }));
}
