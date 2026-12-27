import { ApiError, request, requestForCurrentSession } from './client';

/**
 * Planes y suscripción de una sede.
 *
 * Contrato real de `api-cu-suscripciones` (`feature/cu-suscripciones`). La API
 * es la única autoridad: el portal no calcula precios, prorrateos, estados de
 * cobro ni consentimientos, y nunca aplica un plan por su cuenta. Un plan de
 * pago se aplica **solo** cuando el webhook firmado del proveedor confirma el
 * pago; mientras tanto la sede conserva los límites del plan efectivo (Free).
 *
 * Endpoints:
 * - `GET  /subscriptions/plans`                              catálogo (con sesión)
 * - `GET  /establishments/:id/subscription`                  estado actual
 * - `POST /establishments/:id/subscription`                  contratar un plan
 * - `POST /establishments/:id/subscription/payment-session`  pagar período pendiente
 * - `POST /establishments/:id/subscription/upgrade-quote`    cotizar ascenso
 * - `POST /establishments/:id/subscription/upgrade`          activar cotización
 * - `POST /establishments/:id/subscription/downgrade`        programar descenso
 */

export type Periodicity = 'monthly' | 'quarterly' | 'yearly';

export interface PlanLimits {
  spaces: number;
  monthlyBookings: number;
}

/** Precio por periodicidad en la unidad mínima, como string decimal. */
export interface PlanPrices {
  monthly: string;
  quarterly: string;
  yearly: string;
}

export interface PlanBenefit {
  capability: string;
  label: string;
}

export interface PlanOffer {
  id: string;
  name: string;
  /** Orden comercial: un ascenso sube de nivel y un descenso lo baja. */
  tier: number;
  /** `null` en Free: no se contrata ni se cobra. */
  prices: PlanPrices | null;
  limits: PlanLimits;
  /** Prestaciones del plan. Vacío si la API todavía no las publica. */
  benefits: PlanBenefit[];
}

export interface PlanCatalog {
  currency: string;
  periodicities: Periodicity[];
  plans: PlanOffer[];
}

/** `none` = la sede nunca contrató; sigue con los límites Free. */
export type SubscriptionStatus =
  | 'none'
  | 'pending_payment'
  | 'active'
  | 'paused'
  | 'expired';

export type SubscriptionPeriodStatus = 'pending' | 'paid' | 'failed' | 'expired';

export type SubscriptionChargeStatus = 'pending' | 'approved' | 'paid' | 'paid_unmatched' | 'declined' | 'failed';

export interface ConsentState {
  granted: boolean;
  grantedAt: string | null;
  revokedAt: string | null;
}

export interface SubscriptionPeriod {
  transferStatus?: string | null;
  id: string;
  startsAt: string;
  endsAt: string;
  dueAt: string;
  amountMinor: string;
  currency: string;
  status: SubscriptionPeriodStatus;
  paidAt: string | null;
}

export interface SubscriptionCharge {
  awaitingVerification?: boolean;
  id: string;
  reference: string;
  status: SubscriptionChargeStatus;
  amountMinor: string;
  currency: string;
  providerStatus: string | null;
  createdAt: string;
  confirmedAt: string | null;
}

export interface VenueSubscription {
  timezone?: string;
  usage?:PlanLimits;
  hasSuspensionHistory?:boolean;
  transferDestination?:string;
  couponAmountMinor?:string;
  establishmentId: string;
  status: SubscriptionStatus;
  /** Plan contratado (Free si la sede nunca contrató). */
  planId: string;
  planName: string;
  /** Plan usable hoy: Free mientras no haya un pago confirmado. */
  effectivePlanId: string;
  effectivePlanName: string;
  effectiveLimits: PlanLimits;
  periodicity: Periodicity | null;
  priceMinor: string | null;
  currency: string;
  currentPeriod: { startsAt: string; endsAt: string } | null;
  nextChargeAt: string | null;
  graceEndsAt?: string | null;
  autoRenew: boolean;
  cancelAtPeriodEnd: boolean;
  autoChargeConsent: ConsentState;
  pendingChange: { planId: string; effectiveAt: string } | null;
  consents: {
    storedReference: ConsentState;
    maskedCardData: ConsentState;
  };
  periods: SubscriptionPeriod[];
  latestCharge: SubscriptionCharge | null;
}

/** Contexto real de la sede: plan activo y capacidades contratadas. */
export interface VenueCapabilities {
  establishmentId: string;
  plan: { id: string; name: string };
  capabilities: string[];
}

/** Cotización de ascenso: no cobra; el llamador debe confirmarla. */
export interface UpgradeQuote {
  id: string;
  fromPlanId: string;
  toPlanId: string;
  amountMinor: string;
  currency: string;
  remainingDays: number;
  periodStart: string;
  periodEnd: string;
  expiresAt: string;
}

/**
 * Sesión de pago creada por la API. El formulario lo presenta DaviPay: el
 * portal solo entrega el `sessionId` y nunca recibe datos de tarjeta.
 */
export interface SubscriptionCheckout {
  subscriptionId: string;
  chargeId: string;
  reference: string;
  amountMinor: string;
  currency: string;
  /**
   * Período que paga esta sesión, si la API lo publica. La API actual no lo
   * envía: la vista lo muestra como «período sin confirmar» en vez de reutilizar
   * las fechas de una consulta anterior, que pueden ser de otro período.
   */
  period?: { startsAt: string; endsAt: string } | null;
  checkout: {
    sessionId: string;
    checkoutScriptUrl: string;
    testMode: boolean;
  };
}

const PERIODICITIES: ReadonlySet<string> = new Set([
  'monthly',
  'quarterly',
  'yearly',
]);
const SUBSCRIPTION_STATUSES: ReadonlySet<string> = new Set([
  'none',
  'pending_payment',
  'active',
  'paused',
  'expired',
]);
const PERIOD_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'paid',
  'failed',
  'expired',
]);
const CHARGE_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'approved',
  'paid',
  'paid_unmatched',
  'declined',
  'failed',
]);

export const PLAN_PERIODICITIES: readonly Periodicity[] = [
  'monthly',
  'quarterly',
  'yearly',
];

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

function readCount(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 0) {
    return value;
  }
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return null;
}

function readPeriodicity(value: unknown): Periodicity | null {
  return typeof value === 'string' && PERIODICITIES.has(value)
    ? (value as Periodicity)
    : null;
}

function readBoolean(value: unknown): boolean {
  return value === true;
}

function normalizeLimits(raw: unknown): PlanLimits | null {
  if (!isRecord(raw)) return null;
  const spaces = readCount(raw.spaces);
  const monthlyBookings = readCount(raw.monthlyBookings);
  if (spaces === null || monthlyBookings === null) return null;
  return { spaces, monthlyBookings };
}

function normalizePrices(raw: unknown): PlanPrices | null {
  if (!isRecord(raw)) return null;
  const monthly = readMinor(raw.monthly);
  const quarterly = readMinor(raw.quarterly);
  const yearly = readMinor(raw.yearly);
  if (monthly === null || quarterly === null || yearly === null) return null;
  return { monthly, quarterly, yearly };
}

function normalizeBenefits(raw: unknown): PlanBenefit[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!isRecord(item)) return [];
    const capability = readString(item.capability);
    const label = readString(item.label);
    return capability && label ? [{ capability, label }] : [];
  });
}

function normalizePlan(raw: unknown): PlanOffer | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const name = readString(raw.name);
  const tier = readCount(raw.tier);
  const limits = normalizeLimits(raw.limits);
  if (!id || !name || tier === null || !limits) return null;

  return {
    id,
    name,
    tier,
    // Free llega con `prices: null`: no se contrata ni se cobra.
    prices: raw.prices === null ? null : normalizePrices(raw.prices),
    limits,
    benefits: normalizeBenefits(raw.benefits),
  };
}

/**
 * Catálogo comercial. La API lo expone con `@AuthenticatedOnly`, así que la
 * vista pública no lo pide sin sesión y remite al acceso.
 */
export async function fetchPlanCatalog(): Promise<PlanCatalog> {
  const data = await requestForCurrentSession<unknown>('/subscriptions/plans');

  if (!isRecord(data) || !Array.isArray(data.plans)) {
    throw contractError(
      'PLAN_CATALOG_CONTRACT_INVALID',
      'La API devolvió un catálogo de planes inválido.',
    );
  }

  const plans = data.plans
    .map(normalizePlan)
    .filter((item): item is PlanOffer => item !== null);

  if (plans.length === 0) {
    throw contractError(
      'PLAN_CATALOG_CONTRACT_INVALID',
      'La API devolvió un catálogo de planes vacío.',
    );
  }

  return {
    currency: readString(data.currency) ?? 'COP',
    periodicities: Array.isArray(data.periodicities)
      ? data.periodicities.filter(
          (item): item is Periodicity =>
            typeof item === 'string' && PERIODICITIES.has(item),
        )
      : [...PLAN_PERIODICITIES],
    plans,
  };
}

/**
 * Detalle comercial de un plan (`GET /subscriptions/plans/:planId`).
 *
 * Trae nombre, precio, límites y beneficios. Un 404 significa que el plan no
 * está en el catálogo; el portal no inventa el detalle.
 */
export async function fetchPlanDetail(planId: string): Promise<PlanOffer> {
  const data = await requestForCurrentSession<unknown>(
    `/subscriptions/plans/${encodeURIComponent(planId)}`,
  );
  const plan = normalizePlan(data);
  if (!plan) {
    throw contractError(
      'PLAN_DETAIL_CONTRACT_INVALID',
      'La API devolvió un detalle de plan inválido.',
    );
  }
  return plan;
}

/** Oferta del catálogo público `GET /public/plans`. */
export interface PublicPlanBenefit {
  capability: string;
  label: string;
}

export interface PublicPlanOffer {
  id: string;
  name: string;
  /** `null` en Free: la capa gratuita no se cobra. */
  prices: PlanPrices | null;
  benefits: PublicPlanBenefit[];
}

export interface PublicPlanCatalog {
  currency: string;
  periodicities: Periodicity[];
  plans: PublicPlanOffer[];
}

function normalizePublicPlan(raw: unknown): PublicPlanOffer | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const name = readString(raw.name);
  if (!id || !name) return null;

  const benefits = normalizeBenefits(raw.benefits);

  return {
    id,
    name,
    prices: raw.prices === null ? null : normalizePrices(raw.prices),
    benefits,
  };
}

/**
 * Catálogo público de planes (`GET /public/plans`).
 *
 * Sin sesión: la API publica la misma oferta comercial que
 * `/subscriptions/plans` sin datos internos (`tier`, `limits`) ni de la sede.
 * El portal muestra los precios por periodicidad y las prestaciones tal como
 * llegan; no calcula importes ni deriva límites que la API no envía.
 */
export async function fetchPublicPlanCatalog(): Promise<PublicPlanCatalog> {
  const data = await request<unknown>('/public/plans', { skipAuthRefresh: true });

  if (!isRecord(data) || !Array.isArray(data.plans)) {
    throw contractError(
      'PUBLIC_PLAN_CATALOG_CONTRACT_INVALID',
      'La API devolvió un catálogo público de planes inválido.',
    );
  }

  const plans = data.plans
    .map(normalizePublicPlan)
    .filter((item): item is PublicPlanOffer => item !== null);

  if (plans.length === 0) {
    throw contractError(
      'PUBLIC_PLAN_CATALOG_CONTRACT_INVALID',
      'La API devolvió un catálogo público de planes vacío.',
    );
  }

  return {
    currency: readString(data.currency) ?? 'COP',
    periodicities: Array.isArray(data.periodicities)
      ? data.periodicities.filter(
          (item): item is Periodicity =>
            typeof item === 'string' && PERIODICITIES.has(item),
        )
      : [...PLAN_PERIODICITIES],
    plans,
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

function normalizeConsentState(raw: unknown): ConsentState {
  if (!isRecord(raw)) return { granted: false, grantedAt: null, revokedAt: null };
  return {
    granted: readBoolean(raw.granted),
    grantedAt: readString(raw.grantedAt),
    revokedAt: readString(raw.revokedAt),
  };
}

function normalizePeriod(raw: unknown): SubscriptionPeriod | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const startsAt = readString(raw.startsAt);
  const endsAt = readString(raw.endsAt);
  const amountMinor = readMinor(raw.amountMinor);
  const status = readString(raw.status);
  if (!id || !startsAt || !endsAt || amountMinor === null) return null;
  if (!status || !PERIOD_STATUSES.has(status)) return null;

  return {
    id,
    startsAt,
    endsAt,
    dueAt: readString(raw.dueAt) ?? endsAt,
    amountMinor,
    currency: readString(raw.currency) ?? 'COP',
    status: status as SubscriptionPeriodStatus,
    paidAt: readString(raw.paidAt),
    ...(readString(raw.transferStatus) ? { transferStatus: readString(raw.transferStatus) } : {}),
  };
}

function normalizeCharge(raw: unknown): SubscriptionCharge | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const reference = readString(raw.reference);
  const status = readString(raw.status);
  const amountMinor = readMinor(raw.amountMinor);
  if (!id || !reference || !status || !CHARGE_STATUSES.has(status)) return null;
  if (amountMinor === null) return null;

  return {
    id,
    reference,
    status: status as SubscriptionChargeStatus,
    ...(raw.awaitingVerification === true || status === 'paid_unmatched' ? { awaitingVerification: true } : {}),
    amountMinor,
    currency: readString(raw.currency) ?? 'COP',
    providerStatus: readString(raw.providerStatus),
    createdAt: readString(raw.createdAt) ?? '',
    confirmedAt: readString(raw.confirmedAt),
  };
}

function normalizeSubscription(
  data: unknown,
  establishmentId: string,
): VenueSubscription {
  if (!isRecord(data)) {
    throw contractError(
      'SUBSCRIPTION_CONTRACT_INVALID',
      'La API devolvió una suscripción inválida.',
    );
  }

  const status = readString(data.status);
  const planId = readString(data.planId);
  const planName = readString(data.planName);
  const effectivePlanId = readString(data.effectivePlanId);
  const effectivePlanName = readString(data.effectivePlanName);
  const effectiveLimits = normalizeLimits(data.effectiveLimits);
  const currency = readString(data.currency);

  if (
    !status ||
    !SUBSCRIPTION_STATUSES.has(status) ||
    !planId ||
    !planName ||
    !effectivePlanId ||
    !effectivePlanName ||
    !effectiveLimits ||
    !currency
  ) {
    throw contractError(
      'SUBSCRIPTION_CONTRACT_INVALID',
      'La API devolvió una suscripción sin los datos mínimos.',
    );
  }

  if (data.establishmentId !== establishmentId) {
    throw contractError(
      'SUBSCRIPTION_VENUE_MISMATCH',
      'La API devolvió la suscripción de otra sede.',
    );
  }

  const consents = isRecord(data.consents) ? data.consents : {};
  const period = data.currentPeriod;
  const pending = data.pendingChange;
  const periodStartsAt = isRecord(period) ? readString(period.startsAt) : null;
  const periodEndsAt = isRecord(period) ? readString(period.endsAt) : null;
  const pendingPlanId = isRecord(pending) ? readString(pending.planId) : null;
  const pendingAt = isRecord(pending) ? readString(pending.effectiveAt) : null;

  return {
    establishmentId,
    status: status as SubscriptionStatus,
    ...(readString(data.timezone) ? {timezone:readString(data.timezone)!} : {}),
    ...(data.hasSuspensionHistory===true?{hasSuspensionHistory:true}:{}),
    ...(normalizeLimits(data.usage)?{usage:normalizeLimits(data.usage)!}:{}),
    ...(readString(data.transferDestination) ? {transferDestination:readString(data.transferDestination)!}:{}),
    ...(readMinor(data.couponAmountMinor) ? {couponAmountMinor:readMinor(data.couponAmountMinor)!}:{}),
    planId,
    planName,
    effectivePlanId,
    effectivePlanName,
    effectiveLimits,
    periodicity: readPeriodicity(data.periodicity),
    priceMinor: readMinor(data.priceMinor),
    currency,
    currentPeriod:
      periodStartsAt && periodEndsAt
        ? { startsAt: periodStartsAt, endsAt: periodEndsAt }
        : null,
    nextChargeAt: readString(data.nextChargeAt),
    graceEndsAt: readString(data.graceEndsAt),
    autoRenew: readBoolean(data.autoRenew),
    cancelAtPeriodEnd: readBoolean(data.cancelAtPeriodEnd),
    autoChargeConsent: normalizeConsentState(data.autoChargeConsent),
    pendingChange:
      pendingPlanId && pendingAt
        ? { planId: pendingPlanId, effectiveAt: pendingAt }
        : null,
    consents: {
      storedReference: normalizeConsentState(consents.storedReference),
      maskedCardData: normalizeConsentState(consents.maskedCardData),
    },
    periods: Array.isArray(data.periods)
      ? data.periods
          .map(normalizePeriod)
          .filter((item): item is SubscriptionPeriod => item !== null)
      : [],
    latestCharge: normalizeCharge(data.latestCharge),
  };
}

function subscriptionPath(establishmentId: string, suffix = ''): string {
  return `/establishments/${encodeURIComponent(establishmentId)}/subscription${suffix}`;
}

/**
 * Estado de la suscripción: plan contratado y efectivo, período vigente,
 * consentimientos, períodos y último cargo.
 */
export async function fetchVenueSubscription(
  establishmentId: string,
): Promise<VenueSubscription> {
  const data = await requestForCurrentSession<unknown>(
    subscriptionPath(establishmentId),
  );
  return normalizeSubscription(data, establishmentId);
}

export async function setRenewalConsent(establishmentId: string, grant: boolean): Promise<VenueSubscription> {
  const data = await requestForCurrentSession<unknown>(
    `${subscriptionPath(establishmentId)}/auto-charge-consent`,
    { method: grant ? 'POST' : 'DELETE' },
  );
  return normalizeSubscription(data, establishmentId);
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
 * Normaliza la sesión de pago. Sin `sessionId` ni script del proveedor no hay
 * forma de cobrar, así que el cliente falla en vez de fingir una compra.
 */
function normalizeCheckout(data: unknown): SubscriptionCheckout {
  if (!isRecord(data) || !isRecord(data.checkout)) {
    throw contractError(
      'SUBSCRIPTION_CHECKOUT_CONTRACT_INVALID',
      'La API devolvió un checkout inválido.',
    );
  }

  const sessionId = readString(data.checkout.sessionId);
  const checkoutScriptUrl = safeCheckoutUrl(data.checkout.checkoutScriptUrl);
  const reference = readString(data.reference);
  const amountMinor = readMinor(data.amountMinor);
  // El período es opcional en el contrato: solo se expone cuando la API lo
  // publica completo, para no atribuir datos de otra lectura a esta sesión.
  const rawPeriod = isRecord(data.period) ? data.period : null;
  const periodStartsAt = rawPeriod ? readString(rawPeriod.startsAt) : null;
  const periodEndsAt = rawPeriod ? readString(rawPeriod.endsAt) : null;

  if (!sessionId || !checkoutScriptUrl) {
    throw contractError(
      'SUBSCRIPTION_CHECKOUT_SESSION_INVALID',
      'La API devolvió una sesión de pago sin checkout del proveedor.',
    );
  }
  if (!reference || amountMinor === null) {
    throw contractError(
      'SUBSCRIPTION_CHECKOUT_CONTRACT_INVALID',
      'La API devolvió un checkout sin importe de referencia.',
    );
  }

  return {
    subscriptionId: readString(data.subscriptionId) ?? '',
    chargeId: readString(data.chargeId) ?? '',
    reference,
    amountMinor,
    currency: readString(data.currency) ?? 'COP',
    period:
      periodStartsAt && periodEndsAt
        ? { startsAt: periodStartsAt, endsAt: periodEndsAt }
        : null,
    checkout: {
      sessionId,
      checkoutScriptUrl,
      testMode: readBoolean(data.checkout.testMode),
    },
  };
}

/**
 * Contrata un plan de pago. La API crea la suscripción y el primer período y
 * devuelve la sesión de DaviPay; el plan **no** se aplica hasta que el webhook
 * confirma el pago. Repetir el alta responde 409.
 */
export async function startSubscription(
  establishmentId: string,
  input: { planId: string; periodicity: Periodicity },
): Promise<SubscriptionCheckout> {
  const data = await requestForCurrentSession<unknown>(
    subscriptionPath(establishmentId),
    {
      method: 'POST',
      data: { planId: input.planId, periodicity: input.periodicity },
    },
  );
  return normalizeCheckout(data);
}

/**
 * Reutiliza la sesión viva del período pendiente o abre el siguiente intento
 * tras un rechazo definitivo. Sin período pendiente responde 409.
 */
export function paymentOpeningChecks(venue: string, session: SubscriptionCheckout) {
  const id = session.chargeId;
  return {
    lockKey: 'subscription-payment-' + session.subscriptionId,
    beforeOpen: async () => {
      const result = await requestForCurrentSession<{valid:boolean;chargeId:string}>(
        subscriptionPath(venue, '/attempts/' + encodeURIComponent(id) + '/validate'),
        { method: 'POST', data: {} },
      );
      if (result?.valid !== true || result.chargeId !== id) {
        throw contractError('SUBSCRIPTION_CHECKOUT_ATTEMPT_INVALID', 'No se pudo verificar el intento de pago. Actualiza el plan.');
      }
    },
  };
}

export async function reportTransfer(venue:string,periodId:string,reference:string) {
  return requestForCurrentSession<{id:string;status:string}>(subscriptionPath(venue,'/transfers'),{
    method:'POST',data:{periodId,reference},
  });
}

export async function startPendingPayment(
  establishmentId: string, expectedPeriodId?: string,
): Promise<SubscriptionCheckout> {
  const data = await requestForCurrentSession<unknown>(
    subscriptionPath(establishmentId, '/payment-session') +
      (expectedPeriodId ? '?periodId='+encodeURIComponent(expectedPeriodId) : ''),
    { method: 'POST', data: {} },
  );
  return normalizeCheckout(data);
}

/** Cotiza el ascenso por el importe restante del ciclo. No cobra. */
export async function quotePlanUpgrade(
  establishmentId: string,
  planId: string,
): Promise<UpgradeQuote> {
  const data = await requestForCurrentSession<unknown>(
    subscriptionPath(establishmentId, '/upgrade-quote'),
    { method: 'POST', data: { planId } },
  );

  if (!isRecord(data)) {
    throw contractError(
      'UPGRADE_QUOTE_CONTRACT_INVALID',
      'La API devolvió una cotización inválida.',
    );
  }

  const id = readString(data.id);
  const fromPlanId = readString(data.fromPlanId);
  const toPlanId = readString(data.toPlanId);
  const amountMinor = readMinor(data.amountMinor);

  if (!id || !fromPlanId || !toPlanId || amountMinor === null) {
    throw contractError(
      'UPGRADE_QUOTE_CONTRACT_INVALID',
      'La API devolvió una cotización sin los datos mínimos.',
    );
  }

  return {
    id,
    fromPlanId,
    toPlanId,
    amountMinor,
    currency: readString(data.currency) ?? 'COP',
    remainingDays: readCount(data.remainingDays) ?? 0,
    periodStart: readString(data.periodStart) ?? '',
    periodEnd: readString(data.periodEnd) ?? '',
    expiresAt: readString(data.expiresAt) ?? '',
  };
}

/**
 * Activa una cotización. La API exige `confirmed: true` —la confirmación
 * explícita del importe— y solo aplica el plan cuando el pago se confirma.
 */
export async function confirmPlanUpgrade(
  establishmentId: string,
  quoteId: string,
): Promise<SubscriptionCheckout> {
  const data = await requestForCurrentSession<unknown>(
    subscriptionPath(establishmentId, '/upgrade'),
    { method: 'POST', data: { quoteId, confirmed: true } },
  );
  return normalizeCheckout(data);
}

/**
 * Programa el descenso para el final del ciclo pagado. No cambia el plan
 * actual; se aplica al confirmarse el siguiente pago. Bajar a Free también
 * cancela la renovación.
 */
export async function schedulePlanDowngrade(
  establishmentId: string,
  planId: string,
): Promise<VenueSubscription> {
  const data = await requestForCurrentSession<unknown>(
    subscriptionPath(establishmentId, '/downgrade'),
    { method: 'POST', data: { planId } },
  );
  return normalizeSubscription(data, establishmentId);
}

export const subscriptionKeys = {
  capabilities: (establishmentId?: string) =>
    ['establishment', establishmentId ?? null, 'capabilities'] as const,
  subscription: (establishmentId?: string) =>
    ['establishment', establishmentId ?? null, 'subscription'] as const,
  catalog: () => ['plans', 'catalog'] as const,
  publicCatalog: () => ['plans', 'public-catalog'] as const,
  detail: (planId?: string | null) => ['plans', 'detail', planId ?? null] as const,
};
