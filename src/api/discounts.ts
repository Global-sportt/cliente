import { ApiError, requestForCurrentSession } from './client';

/**
 * Contratos de `src/modules/discounts` de la API de reservas.
 *
 * Promociones y códigos son de la sede: el `establishmentId` viaja en la ruta y
 * el cuerpo nunca lo repite. La API es la autoridad de vigencia, porcentaje y
 * canje; el portal solo valida lo que el dueño escribe antes de enviarlo.
 */

/** Cancha asociada, tal como la devuelve la API. */
export interface PromotionSpaceRef {
  id: string;
  name: string;
  slug: string;
}

/** Código vinculado a una promoción; `usedAt` marca el único canje. */
export interface PromotionDiscountCodeRef {
  id: string;
  code: string;
  percentage: number;
  active: boolean;
  usedAt: string | null;
}

export interface Promotion {
  id: string;
  establishmentId: string;
  name: string;
  description: string | null;
  active: boolean;
  startsAt: string | null;
  endsAt: string | null;
  space: PromotionSpaceRef | null;
  discountCode: PromotionDiscountCodeRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePromotionInput {
  name: string;
  description?: string;
  /** Cancha de la misma sede. */
  spaceId?: string;
  /** Código de descuento existente de la misma sede. */
  discountCodeId?: string;
  startsAt?: string;
  endsAt?: string;
  active?: boolean;
}

/**
 * Edición parcial: omitir deja el campo igual; `null` desasocia la cancha, el
 * código o una fecha.
 */
export interface UpdatePromotionInput {
  name?: string;
  description?: string | null;
  spaceId?: string | null;
  discountCodeId?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  active?: boolean;
}

/** Código de descuento de la sede. Es de un solo uso por reserva. */
export interface DiscountCode {
  id: string;
  establishmentId: string;
  code: string;
  percentage: number;
  validFrom: string;
  validUntil: string;
  active: boolean;
  usedAt: string | null;
  usedByBookingId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDiscountCodeInput {
  code: string;
  percentage: number;
  validFrom: string;
  validUntil: string;
}

export const DISCOUNT_CODE_MIN_PERCENTAGE = 1;
export const DISCOUNT_CODE_MAX_PERCENTAGE = 100;
/** Mismo formato que `DISCOUNT_CODE_PATTERN` en la API. */
export const DISCOUNT_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/;
export const DISCOUNT_CODE_MIN_LENGTH = 3;
export const DISCOUNT_CODE_MAX_LENGTH = 32;

export const discountKeys = {
  promotions: (establishmentId: string) =>
    ['promotions', establishmentId] as const,
  codes: (establishmentId: string) =>
    ['discount-codes', establishmentId] as const,
};

function promotionsPath(establishmentId: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}/promotions`;
}

function codesPath(establishmentId: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}/discount-codes`;
}

export function listPromotions(establishmentId: string): Promise<Promotion[]> {
  return requestForCurrentSession<Promotion[]>(promotionsPath(establishmentId));
}

export function createPromotion(
  establishmentId: string,
  input: CreatePromotionInput,
): Promise<Promotion> {
  return requestForCurrentSession<Promotion>(promotionsPath(establishmentId), {
    method: 'POST',
    data: input,
  });
}

export function updatePromotion(
  establishmentId: string,
  promotionId: string,
  input: UpdatePromotionInput,
): Promise<Promotion> {
  return requestForCurrentSession<Promotion>(
    `${promotionsPath(establishmentId)}/${encodeURIComponent(promotionId)}`,
    { method: 'PATCH', data: input },
  );
}

export function listDiscountCodes(
  establishmentId: string,
): Promise<DiscountCode[]> {
  return requestForCurrentSession<DiscountCode[]>(codesPath(establishmentId));
}

export function createDiscountCode(
  establishmentId: string,
  input: CreateDiscountCodeInput,
): Promise<DiscountCode> {
  return requestForCurrentSession<DiscountCode>(codesPath(establishmentId), {
    method: 'POST',
    data: input,
  });
}

/** Corta la vigencia sin borrar el código ni el descuento ya aplicado. */
export function deactivateDiscountCode(
  establishmentId: string,
  discountCodeId: string,
): Promise<DiscountCode> {
  return requestForCurrentSession<DiscountCode>(
    `${codesPath(establishmentId)}/${encodeURIComponent(discountCodeId)}/deactivate`,
    { method: 'POST', data: {} },
  );
}

const PROMOTION_FIELD_BY_API_NAME: Record<string, string> = {
  name: 'name',
  description: 'description',
  spaceId: 'spaceId',
  discountCodeId: 'codeId',
  startsAt: 'startsAt',
  endsAt: 'endsAt',
  active: 'active',
};

const CODE_FIELD_BY_API_NAME: Record<string, string> = {
  code: 'code',
  percentage: 'percentage',
  validFrom: 'validFrom',
  validUntil: 'validUntil',
};

const PROMOTION_MESSAGE_BY_CODE: Record<string, string> = {
  PROMOTION_NAME_EXISTS: 'Ya existe una promoción con ese nombre en esta sede.',
  PROMOTION_DISCOUNT_CODE_INVALID:
    'El código debe existir en esta sede. Recarga el listado y vuelve a elegirlo.',
  PROMOTION_SPACE_INVALID:
    'La cancha debe pertenecer a esta sede. Recarga el listado y vuelve a elegirla.',
};

const CODE_MESSAGE_BY_CODE: Record<string, string> = {
  DISCOUNT_CODE_EXISTS: 'Ya existe un código con ese nombre en esta sede.',
  DISCOUNT_CODE_NOT_FOUND:
    'El código ya no está disponible. Recarga el listado.',
  DISCOUNT_CODE_NOT_APPLICABLE:
    'El código no existe, no está vigente o ya fue usado.',
};

interface ValidationIssue {
  field?: unknown;
  constraints?: unknown;
}

/**
 * Traduce un error de la API a errores por campo del formulario.
 *
 * La API responde 400 `VALIDATION_ERROR` con `details: [{ field, constraints }]`
 * para DTOs y códigos propios (`409`, `400`) sin `details`; ambos casos deben
 * terminar en el campo que el dueño puede corregir. `formError` queda para los
 * errores que no son de un campo (red, 403, 5xx).
 */
function fieldErrorsFrom(
  error: unknown,
  fieldByApiName: Record<string, string>,
  messageByCode: Record<string, string>,
  fieldByCode: Record<string, string>,
): { fields: Record<string, string>; formError: string | null } {
  const fields: Record<string, string> = {};
  if (!(error instanceof ApiError)) {
    return {
      fields,
      formError: 'No pudimos completar la solicitud. Intenta de nuevo.',
    };
  }

  const codeMessage = messageByCode[error.code];
  const codeField = fieldByCode[error.code];
  if (codeMessage && codeField) fields[codeField] = codeMessage;

  if (Array.isArray(error.problem.details)) {
    for (const entry of error.problem.details as ValidationIssue[]) {
      if (!entry || typeof entry !== 'object') continue;
      if (typeof entry.field !== 'string') continue;
      const field = fieldByApiName[entry.field];
      if (!field || fields[field]) continue;
      const constraints = Array.isArray(entry.constraints)
        ? entry.constraints.filter(
            (item): item is string => typeof item === 'string',
          )
        : [];
      fields[field] =
        constraints[0] ?? 'Revisa este campo con los datos de la sede.';
    }
  }

  if (Object.keys(fields).length > 0) return { fields, formError: null };

  return {
    fields,
    formError:
      codeMessage ??
      (error.status === 403
        ? 'Tu membresía no tiene permiso para administrar promociones y códigos.'
        : error.message),
  };
}

export function promotionFormErrors(error: unknown): {
  fields: Record<string, string>;
  formError: string | null;
} {
  return fieldErrorsFrom(
    error,
    PROMOTION_FIELD_BY_API_NAME,
    PROMOTION_MESSAGE_BY_CODE,
    {
      PROMOTION_NAME_EXISTS: 'name',
      PROMOTION_DISCOUNT_CODE_INVALID: 'codeId',
      PROMOTION_SPACE_INVALID: 'spaceId',
    },
  );
}

export function discountCodeFormErrors(error: unknown): {
  fields: Record<string, string>;
  formError: string | null;
} {
  return fieldErrorsFrom(
    error,
    CODE_FIELD_BY_API_NAME,
    CODE_MESSAGE_BY_CODE,
    {
      DISCOUNT_CODE_EXISTS: 'code',
      DISCOUNT_CODE_NOT_FOUND: 'code',
    },
  );
}
