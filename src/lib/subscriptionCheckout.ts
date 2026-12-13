import type { SubscriptionCheckout, VenueSubscription } from '../api/subscriptions';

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
  /** Período que se paga (`startsAt/endsAt`), cuando la API lo publica. */
  period: string | null;
}

export type PendingPaymentCheck = 'same' | 'changed' | 'unknown';

function readText(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

export function checkoutFingerprint(
  session: Pick<SubscriptionCheckout, 'reference' | 'amountMinor' | 'currency'> | null | undefined,
  period: string | null | undefined,
): CheckoutFingerprint {
  return {
    reference: readText(session?.reference),
    amountMinor: session?.amountMinor ?? null,
    currency: readText(session?.currency),
    period: readText(period),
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
 * Clave del período pendiente según la API (`startsAt/endsAt`). Sin período
 * pendiente publicado devuelve `null`: la vista lo trata como desconocido.
 */
export function pendingPeriodKey(
  subscription: Pick<VenueSubscription, 'periods'> | null | undefined,
): string | null {
  const pending = subscription?.periods.find((period) => period.status === 'pending');
  return pending ? `${pending.startsAt}/${pending.endsAt}` : null;
}

/** Etiqueta legible del período que se va a pagar; nunca lo inventa. */
export function periodKeyLabel(period: string | null | undefined): string {
  const value = readText(period);
  if (!value) return 'período sin confirmar';
  const [startsAt, endsAt] = value.split('/');
  if (!startsAt || !endsAt) return value;
  return `${startsAt.slice(0, 10)} – ${endsAt.slice(0, 10)}`;
}
