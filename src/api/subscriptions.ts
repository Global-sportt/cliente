import { ApiError, request, requestForCurrentSession } from './client';

/**
 * Planes y suscripción de una sede.
 *
 * Contrato **provisional**: la API de este bloque todavía no publica estos
 * endpoints (ver `docs/planes-suscripciones.md`). El cliente no inventa datos:
 * el catálogo solo se pinta si la API responde, y el checkout solo se habilita
 * cuando la propia API declara que soporta los consentimientos. El endpoint de
 * capacidades sí existe hoy y es el que alimenta el plan actual.
 */

export type BillingPeriodicity = 'monthly' | 'yearly';

export interface PlanBenefit {
  capability: string;
  label: string;
}

export interface PlanOffer {
  id: string;
  name: string;
  /** Precio por periodo en la unidad mínima, como string decimal. */
  priceMinor: string;
  currency: string;
  periodicity: BillingPeriodicity;
  benefits: PlanBenefit[];
}

export interface CheckoutConsentSupport {
  /** La API puede guardar la tarjeta para próximos cobros. */
  savedCard: boolean;
  /** La API puede cobrar automáticamente y el usuario puede revocarlo. */
  autoCharge: boolean;
}

export interface PlanCheckoutSupport {
  supported: boolean;
  consents: CheckoutConsentSupport;
}

export interface PlanCatalog {
  currency: string;
  plans: PlanOffer[];
  checkout: PlanCheckoutSupport;
}

export type SubscriptionStatus = 'active' | 'paused' | 'past_due' | 'cancelled';

export type SubscriptionHistoryType =
  | 'created'
  | 'plan_change'
  | 'paused'
  | 'resumed'
  | 'cancelled';

/** Datos enmascarados: nunca llega el número completo de la tarjeta al front. */
export interface MaskedPaymentMethod {
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
}

export interface SubscriptionHistoryEntry {
  id: string;
  type: SubscriptionHistoryType;
  at: string;
  fromPlanId: string | null;
  toPlanId: string | null;
  amountMinor: string | null;
  currency: string | null;
}

export interface VenueSubscription {
  id: string;
  planId: string;
  planName: string;
  status: SubscriptionStatus;
  amountMinor: string;
  currency: string;
  periodicity: BillingPeriodicity;
  startedAt: string;
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  nextChargeAt: string | null;
  pausedAt: string | null;
  paymentMethod: MaskedPaymentMethod | null;
  consents: CheckoutConsentSupport;
  history: SubscriptionHistoryEntry[];
}

export interface VenueCapabilities {
  establishmentId: string;
  plan: { id: string; name: string };
  capabilities: string[];
}

export interface SubscriptionCheckout {
  /** URL hospedada por la pasarela; el portal no captura datos de tarjeta. */
  checkoutUrl: string;
}

const PERIODICITIES: ReadonlySet<string> = new Set(['monthly', 'yearly']);
const SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  'active',
  'paused',
  'past_due',
  'cancelled',
]);
const HISTORY_TYPES: ReadonlySet<string> = new Set([
  'created',
  'plan_change',
  'paused',
  'resumed',
  'cancelled',
]);

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function readMinor(value: unknown): string | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return String(value);
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) return value;
  return null;
}

function readPeriodicity(value: unknown): BillingPeriodicity | null {
  return typeof value === 'string' && PERIODICITIES.has(value)
    ? (value as BillingPeriodicity)
    : null;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function normalizeBenefit(raw: unknown): PlanBenefit | null {
  if (!isRecord(raw)) return null;
  const capability = readString(raw.capability);
  const label = readString(raw.label);
  if (!capability || !label) return null;
  return { capability, label };
}

function normalizePlan(raw: unknown, fallbackCurrency: string): PlanOffer | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const name = readString(raw.name);
  const priceMinor = readMinor(raw.priceMinor);
  const periodicity = readPeriodicity(raw.periodicity);
  if (!id || !name || priceMinor === null || !periodicity) return null;

  return {
    id,
    name,
    priceMinor,
    currency: readString(raw.currency) ?? fallbackCurrency,
    periodicity,
    benefits: Array.isArray(raw.benefits)
      ? raw.benefits.map(normalizeBenefit).filter((item): item is PlanBenefit => item !== null)
      : [],
  };
}

function normalizeConsentSupport(raw: unknown): CheckoutConsentSupport {
  const source = isRecord(raw) ? raw : {};
  return {
    savedCard: readBoolean(source.savedCard),
    autoCharge: readBoolean(source.autoCharge),
  };
}

function normalizeCheckoutSupport(raw: unknown): PlanCheckoutSupport {
  if (!isRecord(raw)) return { supported: false, consents: normalizeConsentSupport(null) };
  // Solo se habilita si la API lo afirma explícitamente, y sin soporte no hay
  // consentimientos que ofrecer: el portal no captura nada.
  const supported = readBoolean(raw.supported);
  return {
    supported,
    consents: normalizeConsentSupport(supported ? raw.consents : null),
  };
}

/**
 * Catálogo de planes. Público: se pide a `/public/plans` sin sesión.
 *
 * Un 404/501 no es un error fatal para el portal: el llamador lo trata como
 * "la API todavía no publica el catálogo" y la vista lo dice sin inventar
 * precios.
 */
export async function fetchPlanCatalog(): Promise<PlanCatalog> {
  const data = await request<unknown>('/public/plans', {
    skipAuthRefresh: true,
  });

  if (!isRecord(data) || !Array.isArray(data.plans)) {
    throw contractError(
      'PLAN_CATALOG_CONTRACT_INVALID',
      'La API devolvió un catálogo de planes inválido.',
    );
  }

  const currency = readString(data.currency) ?? 'COP';
  const plans = data.plans
    .map((item) => normalizePlan(item, currency))
    .filter((item): item is PlanOffer => item !== null);

  return {
    currency,
    plans,
    checkout: normalizeCheckoutSupport(data.checkout),
  };
}

/** Contexto real de la sede: plan activo y capacidades contratadas. */
export async function fetchVenueCapabilities(
  establishmentId: string,
): Promise<VenueCapabilities> {
  const data = await requestForCurrentSession<unknown>(
    `/establishments/${encodeURIComponent(establishmentId)}/capabilities`,
  );

  if (!isRecord(data) || !isRecord(data.plan)) {
    throw contractError(
      'CAPABILITIES_CONTRACT_INVALID',
      'La API devolvió un contexto de plan inválido.',
    );
  }

  const planId = readString(data.plan.id);
  const planName = readString(data.plan.name);
  if (!planId || !planName) {
    throw contractError(
      'CAPABILITIES_CONTRACT_INVALID',
      'La API devolvió un plan sin identificador.',
    );
  }

  if (data.establishmentId !== establishmentId) {
    throw contractError(
      'CAPABILITIES_VENUE_MISMATCH',
      'La API devolvió el plan de otra sede.',
    );
  }

  return {
    establishmentId,
    plan: { id: planId, name: planName },
    capabilities: Array.isArray(data.capabilities)
      ? data.capabilities.filter((item): item is string => typeof item === 'string')
      : [],
  };
}

function normalizePaymentMethod(raw: unknown): MaskedPaymentMethod | null {
  if (!isRecord(raw)) return null;
  const brand = readString(raw.brand);
  const last4 = typeof raw.last4 === 'string' && /^\d{4}$/.test(raw.last4) ? raw.last4 : null;
  if (!brand || !last4) return null;

  const expMonth =
    typeof raw.expMonth === 'number' && raw.expMonth >= 1 && raw.expMonth <= 12
      ? raw.expMonth
      : null;
  const expYear =
    typeof raw.expYear === 'number' && raw.expYear >= 2000 ? raw.expYear : null;

  return { brand, last4, expMonth, expYear };
}

function normalizeHistoryEntry(raw: unknown): SubscriptionHistoryEntry | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const type = readString(raw.type);
  const at = readString(raw.at);
  if (!id || !type || !HISTORY_TYPES.has(type) || !at) return null;

  return {
    id,
    type: type as SubscriptionHistoryType,
    at,
    fromPlanId: readString(raw.fromPlanId),
    toPlanId: readString(raw.toPlanId),
    amountMinor: readMinor(raw.amountMinor),
    currency: readString(raw.currency),
  };
}

function normalizeSubscription(data: unknown, establishmentId: string): VenueSubscription {
  void establishmentId;
  if (!isRecord(data)) {
    throw contractError(
      'SUBSCRIPTION_CONTRACT_INVALID',
      'La API devolvió una suscripción inválida.',
    );
  }

  const plan = isRecord(data.plan) ? data.plan : null;
  const planId = plan ? readString(plan.id) : null;
  const planName = plan ? readString(plan.name) : null;
  const status = readString(data.status);
  const amountMinor = readMinor(data.amountMinor);
  const currency = readString(data.currency);
  const periodicity = readPeriodicity(data.periodicity);
  const startedAt = readString(data.startedAt);

  if (
    !planId ||
    !planName ||
    !status ||
    !SUBSCRIPTION_STATUSES.has(status) ||
    amountMinor === null ||
    !currency ||
    !periodicity ||
    !startedAt
  ) {
    throw contractError(
      'SUBSCRIPTION_CONTRACT_INVALID',
      'La API devolvió una suscripción sin los datos mínimos.',
    );
  }

  return {
    id: readString(data.id) ?? '',
    planId,
    planName,
    status: status as SubscriptionStatus,
    amountMinor,
    currency,
    periodicity,
    startedAt,
    currentPeriodStart: readString(data.currentPeriodStart),
    currentPeriodEnd: readString(data.currentPeriodEnd),
    nextChargeAt: readString(data.nextChargeAt),
    pausedAt: readString(data.pausedAt),
    paymentMethod: normalizePaymentMethod(data.paymentMethod),
    consents: normalizeConsentSupport(data.consents),
    history: Array.isArray(data.history)
      ? data.history
          .map(normalizeHistoryEntry)
          .filter((item): item is SubscriptionHistoryEntry => item !== null)
      : [],
  };
}

/** Suscripción de la sede: importe, fechas, consentimientos e historial. */
export async function fetchVenueSubscription(
  establishmentId: string,
): Promise<VenueSubscription> {
  const data = await requestForCurrentSession<unknown>(
    `/establishments/${encodeURIComponent(establishmentId)}/subscription`,
  );
  return normalizeSubscription(data, establishmentId);
}

export interface CheckoutConsentInput {
  savedCard: boolean;
  autoCharge: boolean;
}

/**
 * Cambios de plan y pausa/reactivación. La API responde la suscripción
 * actualizada; el cliente no calcula importes.
 */
export function requestPlanChange(
  establishmentId: string,
  planId: string,
): Promise<VenueSubscription> {
  return requestForCurrentSession<unknown>(
    `/establishments/${encodeURIComponent(establishmentId)}/subscription/plan`,
    { method: 'POST', data: { planId } },
  ).then((data) => normalizeSubscription(data, establishmentId));
}

export function pauseVenueSubscription(
  establishmentId: string,
): Promise<VenueSubscription> {
  return requestForCurrentSession<unknown>(
    `/establishments/${encodeURIComponent(establishmentId)}/subscription/pause`,
    { method: 'POST', data: {} },
  ).then((data) => normalizeSubscription(data, establishmentId));
}

export function resumeVenueSubscription(
  establishmentId: string,
): Promise<VenueSubscription> {
  return requestForCurrentSession<unknown>(
    `/establishments/${encodeURIComponent(establishmentId)}/subscription/resume`,
    { method: 'POST', data: {} },
  ).then((data) => normalizeSubscription(data, establishmentId));
}

/** Solo acepta enlaces http(s): nunca `javascript:` ni `data:`. */
export function safeCheckoutUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  try {
    const base =
      typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const url = new URL(raw, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Abre el checkout hospedado. El portal solo envía el plan y los
 * consentimientos aceptados; los datos de tarjeta se capturan en la pasarela.
 */
export async function startSubscriptionCheckout(
  establishmentId: string,
  input: { planId: string; consents: CheckoutConsentInput },
): Promise<SubscriptionCheckout> {
  const data = await requestForCurrentSession<unknown>(
    `/establishments/${encodeURIComponent(establishmentId)}/subscription/checkout`,
    {
      method: 'POST',
      data: {
        planId: input.planId,
        consents: {
          savedCard: input.consents.savedCard,
          autoCharge: input.consents.autoCharge,
        },
      },
    },
  );

  if (!isRecord(data)) {
    throw contractError(
      'SUBSCRIPTION_CHECKOUT_CONTRACT_INVALID',
      'La API devolvió un checkout inválido.',
    );
  }

  const checkoutUrl = safeCheckoutUrl(data.checkoutUrl);
  if (!checkoutUrl) {
    throw contractError(
      'SUBSCRIPTION_CHECKOUT_URL_INVALID',
      'La API devolvió un enlace de pago no seguro.',
    );
  }

  return { checkoutUrl };
}

export const subscriptionKeys = {
  capabilities: (establishmentId?: string) =>
    ['establishment', establishmentId ?? null, 'capabilities'] as const,
  subscription: (establishmentId?: string) =>
    ['establishment', establishmentId ?? null, 'subscription'] as const,
  catalog: () => ['plans', 'catalog'] as const,
};
