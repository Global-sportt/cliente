import { ApiError } from '../api/client';
import type { AvailabilitySlot } from '../api/establishments';

/**
 * Selección de franjas del formulario de reservas.
 *
 * La API (`findRequestedRange` en `api-cu-comercial`) acepta un inicio en el
 * borde de una franja generada y un fin en el borde de otra posterior, siempre
 * que las franjas intermedias sean consecutivas en la grilla: 15:00–17:00 es una
 * sola reserva cuyo importe es la suma de las franjas cubiertas. Por eso, cuando
 * lo elegido es un tramo consecutivo de la grilla se envía UNA reserva con sus
 * bordes; cuando hay huecos no hay rango que el servidor pueda cobrar y se
 * mantiene el alta de una reserva por franja.
 *
 * La consecutividad se mide por posición en la grilla y no por reloj: entre dos
 * franjas generadas puede haber el buffer de la cancha, que el portal no
 * conoce. Vecinas en el arreglo significa consecutivas para la API.
 */

export interface SlotRange {
  /** Borde de inicio de la primera franja cubierta. */
  startsAt: string;
  /** Borde de fin de la última franja cubierta. */
  endsAt: string;
  durationMinutes: number;
  /** Suma de las franjas, en unidades menores y como cadena decimal. */
  priceMinor: string;
  currency: string;
  /** Franjas cubiertas, en orden cronológico. */
  slots: AvailabilitySlot[];
}

export type SlotSelection =
  | { kind: 'empty' }
  | { kind: 'range'; range: SlotRange }
  /** Franjas no consecutivas: una reserva por franja, como antes. */
  | { kind: 'separate'; slots: AvailabilitySlot[] }
  /** Alguna franja elegida ya no está libre o desapareció de la grilla. */
  | { kind: 'blocked'; startsAt: string[] }
  /** La grilla cambió de moneda entre franjas: no hay importe que sumar. */
  | { kind: 'mixed-currency' };

export function selectSlots(
  grid: readonly AvailabilitySlot[],
  chosen: readonly string[],
): SlotSelection {
  if (chosen.length === 0) return { kind: 'empty' };

  const indexByStart = new Map(grid.map((slot, index) => [slot.startsAt, index]));
  const picked: Array<{ slot: AvailabilitySlot; index: number }> = [];

  for (const startsAt of chosen) {
    const index = indexByStart.get(startsAt);
    // Una franja que ya no aparece en la grilla no se puede reservar.
    if (index === undefined) return { kind: 'blocked', startsAt: [startsAt] };
    picked.push({ slot: grid[index], index });
  }

  const taken = picked.filter((item) => !item.slot.available);
  if (taken.length > 0) {
    return { kind: 'blocked', startsAt: taken.map((item) => item.slot.startsAt) };
  }

  picked.sort((left, right) => left.index - right.index);
  const slots = picked.map((item) => item.slot);

  const currencies = new Set(slots.map((slot) => slot.currency));
  if (currencies.size > 1) return { kind: 'mixed-currency' };

  const contiguous = picked.every(
    (item, position) =>
      position === 0 || item.index === picked[position - 1]!.index + 1,
  );
  if (!contiguous) return { kind: 'separate', slots };

  const first = slots[0]!;
  const last = slots[slots.length - 1]!;
  return { kind: 'range', range: rangeOf(slots, first.startsAt, last.endsAt) };
}

/**
 * Marca o desmarca una franja de la grilla.
 *
 * Una franja ocupada nunca se suma: el servidor la rechazaría. Pero si ya
 * estaba elegida y otra reserva se la llevó después, se tiene que poder quitar
 * (si no, la selección queda atrapada y el aviso de «ya no está libre» no
 * tiene salida).
 */
export function toggleSlotChoice(
  chosen: readonly string[],
  slot: Pick<AvailabilitySlot, 'startsAt' | 'available'>,
): string[] {
  if (chosen.includes(slot.startsAt)) {
    return chosen.filter((item) => item !== slot.startsAt);
  }
  if (!slot.available) return [...chosen];
  return [...chosen, slot.startsAt];
}

/** Bordes de una reserva que cubre las franjas dadas. */
function rangeOf(
  slots: readonly AvailabilitySlot[],
  startsAt: string,
  endsAt: string,
): SlotRange {
  let total = 0n;
  for (const slot of slots) total += BigInt(slot.priceMinor);

  return {
    startsAt,
    endsAt,
    durationMinutes: Math.round(
      (Date.parse(endsAt) - Date.parse(startsAt)) / 60_000,
    ),
    priceMinor: total.toString(),
    currency: slots[0]!.currency,
    slots: [...slots],
  };
}

/**
 * Franjas de la grilla que cubren un rango, para adoptar una alternativa que
 * propuso el servidor tras un 409 sin perder el resto del formulario.
 */
export function slotsCovering(
  grid: readonly AvailabilitySlot[],
  startsAt: string,
  endsAt: string,
): AvailabilitySlot[] {
  const from = Date.parse(startsAt);
  const to = Date.parse(endsAt);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) return [];
  return grid.filter(
    (slot) => Date.parse(slot.startsAt) >= from && Date.parse(slot.endsAt) <= to,
  );
}

/**
 * Alternativas que el servidor propone cuando responde 409 `SLOT_TAKEN`.
 * `null` cuando el error no es un cruce de franja.
 */
export function slotTakenAlternatives(
  error: unknown,
): Array<{ startsAt: string; endsAt: string; priceMinor: string }> | null {
  if (!(error instanceof ApiError) || error.code !== 'SLOT_TAKEN') return null;
  const details = error.problem.details;
  if (!details || typeof details !== 'object') return [];
  const alternatives = (details as { alternatives?: unknown }).alternatives;
  if (!Array.isArray(alternatives)) return [];

  const parsed: Array<{ startsAt: string; endsAt: string; priceMinor: string }> = [];
  for (const entry of alternatives) {
    if (!entry || typeof entry !== 'object') continue;
    const candidate = entry as {
      startsAt?: unknown;
      endsAt?: unknown;
      priceMinor?: unknown;
    };
    if (
      typeof candidate.startsAt !== 'string' ||
      typeof candidate.endsAt !== 'string'
    ) {
      continue;
    }
    parsed.push({
      startsAt: candidate.startsAt,
      endsAt: candidate.endsAt,
      priceMinor:
        typeof candidate.priceMinor === 'string' ? candidate.priceMinor : '',
    });
  }
  return parsed;
}

/** «2 h», «1 h 30 min», «45 min». */
export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  if (rest === 0) return `${hours} h`;
  return `${hours} h ${rest} min`;
}
