import {
  DISCOUNT_CODE_MAX_LENGTH,
  DISCOUNT_CODE_MAX_PERCENTAGE,
  DISCOUNT_CODE_MIN_LENGTH,
  DISCOUNT_CODE_MIN_PERCENTAGE,
  DISCOUNT_CODE_PATTERN,
  type CreateDiscountCodeInput,
  type CreatePromotionInput,
  type DiscountCode,
  type Promotion,
  type UpdatePromotionInput,
} from '../api/discounts';
import {
  dayEndIso,
  dayKeyFromInstant,
  dayStartIso,
  shiftDate,
} from './venueTime';

/**
 * Reglas de formulario de promociones y códigos.
 *
 * Son espejo de `src/modules/discounts` en la API: aquí solo se evita enviar lo
 * que el servidor rechazaría. La vigencia se escribe como fecha local de la
 * sede y se convierte al instante ISO de apertura/cierre del día.
 */

export type PromotionField =
  | 'name'
  | 'description'
  | 'spaceId'
  | 'codeId'
  | 'startsAt'
  | 'endsAt';

export type PromotionDraft = Record<PromotionField, string>;

export type PromotionFieldErrors = Partial<Record<PromotionField, string>>;


export function emptyPromotionDraft(today: string): PromotionDraft {
  return {
    name: '',
    description: '',
    spaceId: '',
    codeId: '',
    startsAt: today,
    endsAt: shiftDate(today, 7),
  };
}

export function promotionDraftFrom(
  promotion: Promotion,
  timeZone: string,
): PromotionDraft {
  return {
    name: promotion.name,
    description: promotion.description ?? '',
    spaceId: promotion.space?.id ?? '',
    codeId: promotion.discountCode?.id ?? '',
    startsAt: promotion.startsAt
      ? dayKeyFromInstant(promotion.startsAt, timeZone)
      : '',
    endsAt: promotion.endsAt
      ? dayKeyFromInstant(promotion.endsAt, timeZone)
      : '',
  };
}

/** `YYYY-MM-DD` → `DD/MM/YYYY` sin pasar por zonas horarias. */
export function formatDayKey(key: string): string {
  const [year, month, day] = key.split('-');
  if (!year || !month || !day) return key;
  return `${day}/${month}/${year}`;
}

export function promoteStateLabel(state: PromotionStateName): string {
  if (state === 'scheduled') return 'Programada';
  if (state === 'expired') return 'Vencida';
  if (state === 'inactive') return 'Inactiva';
  return 'Activa';
}

export type PromotionStateName = 'active' | 'scheduled' | 'expired' | 'inactive';

export function promotionState(
  promotion: Pick<Promotion, 'active' | 'startsAt' | 'endsAt'>,
  today: string,
  timeZone: string,
): PromotionStateName {
  if (!promotion.active) return 'inactive';
  if (
    promotion.endsAt &&
    dayKeyFromInstant(promotion.endsAt, timeZone) < today
  ) {
    return 'expired';
  }
  if (
    promotion.startsAt &&
    dayKeyFromInstant(promotion.startsAt, timeZone) > today
  ) {
    return 'scheduled';
  }
  return 'active';
}

/** Activas y programadas cuentan como «activas»: siguen vigentes hacia adelante. */
export function promotionFilterGroup(
  state: PromotionStateName,
): 'active' | 'inactive' {
  return state === 'active' || state === 'scheduled' ? 'active' : 'inactive';
}

export function validatePromotionDraft(
  draft: PromotionDraft,
  today: string,
  options: { previous?: PromotionDraft } = {},
): PromotionFieldErrors {
  const errors: PromotionFieldErrors = {};
  const name = draft.name.trim();

  if (!name) {
    errors.name = 'Escribe el nombre de la promoción.';
  } else if (name.length > 80) {
    errors.name = 'El nombre no puede superar 80 caracteres.';
  }

  if (draft.description.trim().length > 300) {
    errors.description = 'La descripción no puede superar 300 caracteres.';
  }

  // Al editar, la vigencia que el dueño no tocó se conserva tal cual: una
  // promoción ya vencida o sin fecha de fin debe poder renombrarse sin
  // obligarlo a mover sus fechas.
  const previous = options.previous;
  const startChanged = !previous || draft.startsAt !== previous.startsAt;
  const endChanged = !previous || draft.endsAt !== previous.endsAt;

  if (startChanged && !draft.startsAt) {
    errors.startsAt = 'Selecciona la fecha de inicio.';
  }
  if (endChanged) {
    if (!draft.endsAt) errors.endsAt = 'Selecciona la fecha de fin.';
    else if (draft.endsAt < today) {
      errors.endsAt = 'La promoción quedaría vencida desde el inicio.';
    }
  }
  if ((startChanged || endChanged) && draft.startsAt && draft.endsAt) {
    if (draft.endsAt < draft.startsAt) {
      errors.endsAt = 'La fecha de fin no puede ser anterior al inicio.';
    }
  }

  return errors;
}

/** Cuerpo del alta: las fechas se envían como apertura/cierre del día local. */
export function promotionCreateInput(
  draft: PromotionDraft,
  timeZone: string,
): CreatePromotionInput {
  const input: CreatePromotionInput = { name: draft.name.trim() };
  const description = draft.description.trim();
  if (description) input.description = description;
  if (draft.spaceId) input.spaceId = draft.spaceId;
  if (draft.codeId) input.discountCodeId = draft.codeId;
  if (draft.startsAt) input.startsAt = dayStartIso(draft.startsAt, timeZone);
  if (draft.endsAt) input.endsAt = dayEndIso(draft.endsAt, timeZone);
  return input;
}

/**
 * PATCH parcial: solo los campos que cambiaron. Un valor vacío que antes tenía
 * contenido se envía como `null` para desasociarlo, como documenta la API.
 */
export function promotionUpdateInput(
  promotion: Promotion,
  draft: PromotionDraft,
  timeZone: string,
): UpdatePromotionInput {
  const current = promotionDraftFrom(promotion, timeZone);
  const input: UpdatePromotionInput = {};

  const name = draft.name.trim();
  if (name !== current.name) input.name = name;
  if (draft.description.trim() !== current.description.trim()) {
    input.description = draft.description.trim() || null;
  }
  if (draft.spaceId !== current.spaceId) {
    input.spaceId = draft.spaceId || null;
  }
  if (draft.codeId !== current.codeId) {
    input.discountCodeId = draft.codeId || null;
  }
  if (draft.startsAt !== current.startsAt) {
    input.startsAt = draft.startsAt
      ? dayStartIso(draft.startsAt, timeZone)
      : null;
  }
  if (draft.endsAt !== current.endsAt) {
    input.endsAt = draft.endsAt ? dayEndIso(draft.endsAt, timeZone) : null;
  }

  return input;
}

/**
 * Códigos que puede elegir la promoción que se está editando: los que no usa
 * otra promoción. Mover el código de otra promoción cambiaría su descuento sin
 * que su dueño lo espere, así que no se ofrece.
 */
export function assignableCodes(
  codes: readonly DiscountCode[],
  promotions: readonly Promotion[],
  promotionId: string | null,
): DiscountCode[] {
  const linkedElsewhere = new Set(
    promotions
      .filter((promotion) => promotion.id !== promotionId)
      .map((promotion) => promotion.discountCode?.id)
      .filter((id): id is string => Boolean(id)),
  );

  return codes.filter((code) => {
    if (code.usedAt || !code.active) return false;
    return !linkedElsewhere.has(code.id);
  });
}

export type DiscountCodeStateName = 'active' | 'scheduled' | 'expired' | 'used' | 'inactive';

export function discountCodeState(
  code: Pick<DiscountCode, 'active' | 'validFrom' | 'validUntil' | 'usedAt'>,
  now: Date = new Date(),
): DiscountCodeStateName {
  if (code.usedAt) return 'used';
  if (!code.active) return 'inactive';
  if (new Date(code.validUntil).getTime() < now.getTime()) return 'expired';
  if (new Date(code.validFrom).getTime() > now.getTime()) return 'scheduled';
  return 'active';
}

export function discountCodeStateLabel(state: DiscountCodeStateName): string {
  switch (state) {
    case 'used':
      return 'Usado';
    case 'inactive':
      return 'Inactivo';
    case 'expired':
      return 'Vencido';
    case 'scheduled':
      return 'Programado';
    default:
      return 'Vigente';
  }
}

export interface DiscountCodeDraft {
  code: string;
  /** Como lo escribe el dueño; se valida como entero 1–100. */
  percentage: string;
  /** `YYYY-MM-DD` local de la sede. */
  validFrom: string;
  validUntil: string;
}

export type DiscountCodeField = keyof DiscountCodeDraft;
export type DiscountCodeFieldErrors = Partial<
  Record<DiscountCodeField, string>
>;

export function emptyDiscountCodeDraft(today: string): DiscountCodeDraft {
  return {
    code: '',
    percentage: '10',
    validFrom: today,
    validUntil: shiftDate(today, 30),
  };
}

export function normalizeDiscountCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** Mismo patrón que la API, sobre el valor ya normalizado. */
export function isValidDiscountCodeFormat(value: string): boolean {
  return (
    DISCOUNT_CODE_PATTERN.test(value) &&
    value.length >= DISCOUNT_CODE_MIN_LENGTH &&
    value.length <= DISCOUNT_CODE_MAX_LENGTH
  );
}

export function validateDiscountCodeDraft(
  draft: DiscountCodeDraft,
  today: string,
  existingCodes: readonly Pick<DiscountCode, 'code' | 'id'>[] = [],
): DiscountCodeFieldErrors {
  const errors: DiscountCodeFieldErrors = {};
  const code = normalizeDiscountCode(draft.code);

  if (!isValidDiscountCodeFormat(code)) {
    errors.code =
      'Usa de 3 a 32 caracteres: empieza por letra o número y solo admite letras, números, guiones y guiones bajos.';
  } else if (existingCodes.some((item) => item.code === code)) {
    errors.code = 'Ya existe un código con ese nombre en esta sede.';
  }

  const percentage = Number(draft.percentage);
  if (draft.percentage.trim() === '' || !Number.isFinite(percentage)) {
    errors.percentage = 'Escribe el porcentaje de descuento.';
  } else if (
    !Number.isInteger(percentage) ||
    percentage < DISCOUNT_CODE_MIN_PERCENTAGE ||
    percentage > DISCOUNT_CODE_MAX_PERCENTAGE
  ) {
    errors.percentage = `El porcentaje debe ser un entero entre ${DISCOUNT_CODE_MIN_PERCENTAGE} y ${DISCOUNT_CODE_MAX_PERCENTAGE}.`;
  }

  if (!draft.validFrom) {
    errors.validFrom = 'Selecciona el inicio de la vigencia.';
  } else if (draft.validFrom < today) {
    errors.validFrom = 'La vigencia no puede empezar en el pasado.';
  }
  if (!draft.validUntil) {
    errors.validUntil = 'Selecciona el fin de la vigencia.';
  } else if (draft.validFrom && draft.validUntil < draft.validFrom) {
    errors.validUntil = 'El fin debe ser posterior al inicio.';
  }

  return errors;
}

export function discountCodeCreateInput(
  draft: DiscountCodeDraft,
  timeZone: string,
): CreateDiscountCodeInput {
  return {
    code: normalizeDiscountCode(draft.code),
    percentage: Number(draft.percentage),
    validFrom: dayStartIso(draft.validFrom, timeZone),
    validUntil: dayEndIso(draft.validUntil, timeZone),
  };
}
