import { newIdempotencyKey } from './creditModel';

/**
 * Claves de idempotencia de abonos, fuera del ciclo de vida del panel.
 *
 * Un timeout deja la intención viva: si el panel se desmonta o el crédito se
 * vuelve a abrir, el reintento debe repetir la misma clave para que la API,
 * idempotente, devuelva el abono ya registrado en vez de cobrar dos veces. Por
 * eso el almacén no es un `ref` del componente.
 *
 * Vive solo en memoria, acotado a las últimas intenciones de la pestaña. Nunca
 * escribe en `localStorage` ni guarda la nota en claro: la firma lleva su
 * huella, no el texto, para no persistir datos personales.
 */
export interface PaymentIntentInput {
  amountMinor: string;
  method: string;
  note: string | null;
}

/** Intenciones recordadas a la vez; las más viejas se descartan primero. */
const MAX_INTENTS = 50;

const intents = new Map<string, string>();

/** FNV-1a de 32 bits: huella estable de la nota y sin PII en la firma. */
function noteFingerprint(note: string | null): string {
  const text = note?.trim() ?? '';
  if (!text) return '0';
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16);
}

/**
 * Firma de la intención: sede, cuenta, monto, método y huella de la nota. Dos
 * abonos con la misma firma son el mismo cobro; cualquier cambio abre otro.
 */
export function paymentIntentSignature(
  establishmentId: string,
  creditId: string,
  input: PaymentIntentInput,
): string {
  return [
    establishmentId,
    creditId,
    input.amountMinor,
    input.method,
    noteFingerprint(input.note),
  ].join('|');
}

/**
 * Clave de la intención bajo la misma cuenta y sede. Reintentar el mismo abono
 * devuelve la clave original, aunque el panel se haya desmontado o reabierto.
 */
export function paymentIntentKey(
  establishmentId: string,
  creditId: string,
  input: PaymentIntentInput,
  createKey: () => string = newIdempotencyKey,
): string {
  const signature = paymentIntentSignature(establishmentId, creditId, input);
  const existing = intents.get(signature);
  if (existing) return existing;

  const key = createKey();
  intents.set(signature, key);
  if (intents.size > MAX_INTENTS) {
    const oldest = intents.keys().next();
    if (!oldest.done) intents.delete(oldest.value);
  }
  return key;
}

/** Un abono confirmado cierra su intención: el siguiente cobro usa clave nueva. */
export function forgetPaymentIntent(
  establishmentId: string,
  creditId: string,
  input: PaymentIntentInput,
): void {
  intents.delete(paymentIntentSignature(establishmentId, creditId, input));
}

/** Descarta todas las intenciones (desmontaje de la app y pruebas). */
export function resetPaymentIntents(): void {
  intents.clear();
}

/** Intenciones recordadas; solo para pruebas. */
export function paymentIntentCount(): number {
  return intents.size;
}
