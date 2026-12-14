import { ApiError } from '../api/client';
import type { SubscriptionCheckout } from '../api/subscriptions';

/**
 * Cotejo de una reapertura de pago.
 *
 * El portal no crea cobros: al reabrir un pago pendiente la API puede devolver
 * la misma sesión o el siguiente intento, con otro importe o referencia. Antes
 * de entregar la sesión al SDK hay que comprobar que sigue siendo el mismo pago
 * que la persona ya vio. Si cambió o no hay con qué compararlo, la vista muestra
 * los datos nuevos y exige una confirmación explícita.
 */
export interface CheckoutFingerprint {
  reference: string | null;
  amountMinor: string | null;
  currency: string | null;
  /** Período que paga la propia sesión, cuando la API lo publica. */
  period: string | null;
}

export type PendingPaymentCheck = 'same' | 'changed' | 'unknown';

function readText(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

/**
 * Período que paga **la sesión**, no la consulta anterior de «Mi plan».
 *
 * La API actual no lo devuelve; entonces es `null` y la vista dice «período sin
 * confirmar» en lugar de fechas de otra lectura, que pueden ser del período
 * anterior al que la API acaba de devolver.
 */
export function sessionPeriodKey(
  session: Pick<SubscriptionCheckout, 'period'> | null | undefined,
): string | null {
  const startsAt = readText(session?.period?.startsAt);
  const endsAt = readText(session?.period?.endsAt);
  return startsAt && endsAt ? `${startsAt}/${endsAt}` : null;
}

export function checkoutFingerprint(
  session: Pick<
    SubscriptionCheckout,
    'reference' | 'amountMinor' | 'currency' | 'period'
  > | null | undefined,
): CheckoutFingerprint {
  return {
    reference: readText(session?.reference),
    amountMinor: session?.amountMinor ?? null,
    currency: readText(session?.currency),
    period: sessionPeriodKey(session),
  };
}

/**
 * `same`: es el mismo pago ya mostrado. `changed`: la API devolvió otro pago.
 * `unknown`: falta la referencia, el importe o la sesión anterior, así que no
 * se puede afirmar que sea el mismo pago.
 */
export function classifyPendingPayment(
  previous: CheckoutFingerprint | null | undefined,
  next: CheckoutFingerprint | null | undefined,
): PendingPaymentCheck {
  if (!previous || !next) return 'unknown';
  if (!previous.reference || !previous.amountMinor) return 'unknown';
  if (!next.reference || !next.amountMinor) return 'unknown';

  if (
    previous.reference !== next.reference ||
    previous.amountMinor !== next.amountMinor ||
    previous.currency !== next.currency
  ) {
    return 'changed';
  }
  if (previous.period && next.period && previous.period !== next.period) {
    return 'changed';
  }
  return 'same';
}

/**
 * Una solicitud de pago sin respuesta llegó a la API y pudo registrarse igual:
 * red, timeout, 5xx o una respuesta ilegible. Reintentar el mismo POST a ciegas
 * puede duplicar el cobro o chocar con el 409 documentado. Un 4xx es una
 * respuesta legítima del contrato (sede sin período pendiente, suscripción
 * existente), así que no es incierto: se muestra su mensaje y no se reconcilia.
 */
export function chargeOutcomeUncertain(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  if (error.status === 0) return true;
  return error.status >= 500;
}

/** Etiqueta legible del período que se va a pagar; nunca lo inventa. */
export function periodKeyLabel(period: string | null | undefined): string {
  const value = readText(period);
  if (!value) return 'período sin confirmar';
  const [startsAt, endsAt] = value.split('/');
  if (!startsAt || !endsAt) return value;
  return `${startsAt.slice(0, 10)} – ${endsAt.slice(0, 10)}`;
}
