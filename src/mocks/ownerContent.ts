import { dateInTimeZone } from '../dashboard/venueTime';

/**
 * Contenido del dueño (noticias, promociones y códigos) con datos locales.
 *
 * La API todavía no expone estos módulos: este archivo define el contrato que
 * se le pedirá y las reglas que deben vivir en el servidor. La persistencia
 * vive en `ownerContentStore.ts` (localStorage) y es solo para demo.
 */

export const NEWS_CATEGORIES = ['Promociones', 'Eventos', 'Avisos'] as const;
export type NewsCategory = (typeof NEWS_CATEGORIES)[number];

export const PROMOTION_CATEGORIES = [
  'Descuentos',
  'Promociones',
  'Productos',
] as const;
export type PromotionCategory = (typeof PROMOTION_CATEGORIES)[number];

export type DiscountType = 'percent' | 'fixed';
export type ContentStatus = 'active' | 'inactive';
/** Alcance de una noticia: una sede concreta o todo el portal. */
export type NewsScope = 'venue' | 'general';
export type ContentState = 'active' | 'inactive' | 'expired';
export type PromoCodeState = 'active' | 'inactive' | 'expired' | 'exhausted';
export type ContentFilter = 'all' | 'active' | 'inactive';
export type CodeAssociation = 'promotion' | 'client' | 'none';

/** Ciudad de demostración: la API aún no expone `establishment.city`. */
export const MOCK_CITY = 'Barranquilla';

export interface NewsItem {
  id: string;
  /** `null` en noticias generales: no pertenecen a una sede. */
  establishmentId: string | null;
  scope: NewsScope;
  title: string;
  category: NewsCategory;
  body: string;
  imageUrl: string | null;
  endsAt: string;
  status: ContentStatus;
  /**
   * Contenido de demostración del panel. Nunca se publica en el portal: el
   * listado público solo muestra lo que el dueño creó.
   */
  demo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Promotion {
  id: string;
  establishmentId: string;
  title: string;
  category: PromotionCategory;
  description: string;
  imageUrl: string | null;
  startsAt: string;
  endsAt: string;
  status: ContentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PromoCode {
  id: string;
  establishmentId: string;
  code: string;
  discountType: DiscountType;
  /** Porcentaje (1–100) o valor en unidades menores, igual que la API. */
  discountValue: number;
  expiresAt: string;
  maxRedemptions: number;
  onePerUser: boolean;
  promotionId: string | null;
  clientId: string | null;
  clientName: string | null;
  clientEmail: string | null;
  status: ContentStatus;
  redeemedBy: string[];
  deliveredAt: string | null;
  createdAt: string;
}

export interface NewsDraft {
  title: string;
  category: NewsCategory | '';
  body: string;
  imageUrl: string | null;
  endsAt: string;
  scope: NewsScope;
}

export interface PromotionDraft {
  title: string;
  category: PromotionCategory | '';
  description: string;
  imageUrl: string | null;
  startsAt: string;
  endsAt: string;
}

export interface PromoCodeDraft {
  code: string;
  discountType: DiscountType;
  discountValue: number | '';
  expiresAt: string;
  maxRedemptions: number | '';
  onePerUser: boolean;
  association: CodeAssociation;
  promotionId: string;
  clientId: string;
}

export interface MockClient {
  id: string;
  name: string;
  email: string;
}

/** Clientes de demostración para el código atado a una persona. */
export const MOCK_CLIENTS: MockClient[] = [
  { id: 'client-1', name: 'Carlos Pérez', email: 'carlos@correo.co' },
  { id: 'client-2', name: 'Ana Gómez', email: 'ana@correo.co' },
  { id: 'client-3', name: 'Luis Rodríguez', email: 'luis@correo.co' },
];

export const MOCK_CLIENT = MOCK_CLIENTS[0];

export type FieldErrors = Record<string, string>;

export function todayKey(): string {
  return dateInTimeZone('America/Bogota');
}

export function shiftDay(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` → `DD/MM/YYYY` sin pasar por zonas horarias. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');
  if (!year || !month || !day) return isoDate;
  return `${day}/${month}/${year}`;
}

export function contentState(
  status: ContentStatus,
  endsAt: string,
  today: string,
): ContentState {
  if (status === 'inactive') return 'inactive';
  if (endsAt < today) return 'expired';
  return 'active';
}

export function matchesFilter(
  state: ContentState,
  filter: ContentFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'active') return state === 'active';
  return state !== 'active';
}

export function promoCodeState(code: PromoCode, today: string): PromoCodeState {
  if (code.status === 'inactive') return 'inactive';
  if (code.expiresAt < today) return 'expired';
  if (code.redeemedBy.length >= code.maxRedemptions) return 'exhausted';
  return 'active';
}

export function promoCodeLabel(state: PromoCodeState): string {
  if (state === 'expired') return 'Vencido';
  if (state === 'exhausted') return 'Agotado';
  if (state === 'inactive') return 'Inactivo';
  return 'Activo';
}

export function contentLabel(state: ContentState): string {
  if (state === 'expired') return 'Vencida';
  if (state === 'inactive') return 'Inactiva';
  return 'Activa';
}

export function discountLabel(code: {
  discountType: DiscountType;
  discountValue: number;
}): string {
  if (code.discountType === 'percent') return `${code.discountValue}%`;
  const major = Math.round(code.discountValue / 100);
  return `$ ${new Intl.NumberFormat('es-CO').format(major)}`;
}

export function normalizeCode(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

let fallbackRandom = 0;

/** Aleatoriedad del generador de códigos: `crypto` y, si falta, un contador. */
function secureUnit(): number {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function'
  ) {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0] / 0x1_0000_0000;
  }
  fallbackRandom += 1;
  return (fallbackRandom % 997) / 997;
}

export function generatePromoCode(
  length = 8,
  random?: () => number,
): string {
  const pick = random ?? secureUnit;
  let code = '';
  for (let index = 0; index < length; index += 1) {
    code += CODE_ALPHABET[Math.floor(pick() * CODE_ALPHABET.length)];
  }
  return code;
}

export function validateNewsDraft(
  draft: NewsDraft,
  today: string,
): FieldErrors {
  const errors: FieldErrors = {};
  const title = draft.title.trim();

  if (title.length < 3) errors.title = 'Escribe un título de al menos 3 caracteres.';
  else if (title.length > 160) errors.title = 'El título no puede superar 160 caracteres.';

  if (!draft.category) errors.category = 'Selecciona una categoría.';
  if (!draft.body.trim()) errors.body = 'Escribe el contenido de la noticia.';
  if (draft.scope !== 'venue' && draft.scope !== 'general') {
    errors.scope = 'Selecciona el alcance de la noticia.';
  }

  if (!draft.endsAt) errors.endsAt = 'Selecciona la fecha de vigencia.';
  else if (draft.endsAt < today) errors.endsAt = 'La vigencia no puede quedar en el pasado.';

  return errors;
}

export function validatePromotionDraft(
  draft: PromotionDraft,
  today: string,
): FieldErrors {
  const errors: FieldErrors = {};
  const title = draft.title.trim();

  if (title.length < 3) errors.title = 'Escribe un título de al menos 3 caracteres.';
  else if (title.length > 100) errors.title = 'El título no puede superar 100 caracteres.';

  if (!draft.category) errors.category = 'Selecciona una categoría.';

  if (!draft.startsAt) errors.startsAt = 'Selecciona la fecha de inicio.';
  if (!draft.endsAt) errors.endsAt = 'Selecciona la fecha de fin.';
  else if (draft.startsAt && draft.endsAt < draft.startsAt) {
    errors.endsAt = 'La fecha de fin no puede ser anterior al inicio.';
  } else if (draft.endsAt < today) {
    errors.endsAt = 'La promoción quedaría vencida desde el inicio.';
  }

  return errors;
}

export function validatePromoCodeDraft(
  draft: PromoCodeDraft,
  today: string,
  existingCodes: PromoCode[],
  ignoreId?: string,
): FieldErrors {
  const errors: FieldErrors = {};
  const code = normalizeCode(draft.code);

  if (!/^[A-Z0-9-]{4,24}$/.test(code)) {
    errors.code = 'Usa entre 4 y 24 caracteres: letras, números o guiones.';
  } else if (
    existingCodes.some(
      (item) => item.id !== ignoreId && item.code === code,
    )
  ) {
    errors.code = 'Ya existe un código con ese nombre en esta sede.';
  }

  const value = Number(draft.discountValue);
  if (!Number.isFinite(value) || draft.discountValue === '') {
    errors.discountValue = 'Escribe el descuento.';
  } else if (draft.discountType === 'percent' && (value < 1 || value > 100 || !Number.isInteger(value))) {
    errors.discountValue = 'El porcentaje debe ser un entero entre 1 y 100.';
  } else if (draft.discountType === 'fixed' && (value < 100 || !Number.isInteger(value))) {
    errors.discountValue = 'El valor fijo debe ser mayor a cero.';
  }

  if (!draft.expiresAt) errors.expiresAt = 'Selecciona la fecha de vencimiento.';
  else if (draft.expiresAt < today) errors.expiresAt = 'El vencimiento no puede estar en el pasado.';

  const max = Number(draft.maxRedemptions);
  if (draft.maxRedemptions === '' || !Number.isInteger(max) || max < 1 || max > 100000) {
    errors.maxRedemptions = 'Define un máximo entre 1 y 100.000 reclamos.';
  }

  if (draft.association === 'promotion' && !draft.promotionId) {
    errors.promotionId = 'Selecciona la promoción.';
  }
  if (draft.association === 'client' && !draft.clientId) {
    errors.clientId = 'Selecciona el cliente.';
  }

  return errors;
}

export type RedeemError =
  | 'NOT_FOUND'
  | 'INACTIVE'
  | 'EXPIRED'
  | 'NOT_ASSIGNED_CLIENT'
  | 'ALREADY_REDEEMED'
  | 'EXHAUSTED';

export type RedeemResult =
  | { ok: true }
  | { ok: false; error: RedeemError };

/**
 * Misma secuencia que debe implementar la API al reclamar. Devuelve el motivo
 * para pruebas; el portal no lo muestra al jugador.
 */
export function redeemPromoCode(
  code: PromoCode,
  userId: string,
  today: string,
): RedeemResult {
  if (code.status === 'inactive') return { ok: false, error: 'INACTIVE' };
  if (code.expiresAt < today) return { ok: false, error: 'EXPIRED' };
  if (code.clientId && code.clientId !== userId) {
    return { ok: false, error: 'NOT_ASSIGNED_CLIENT' };
  }
  if (code.onePerUser && code.redeemedBy.includes(userId)) {
    return { ok: false, error: 'ALREADY_REDEEMED' };
  }
  if (code.redeemedBy.length >= code.maxRedemptions) {
    return { ok: false, error: 'EXHAUSTED' };
  }
  return { ok: true };
}
