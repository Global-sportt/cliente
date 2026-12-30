import type {
  ConsentState,
  Periodicity,
  PlanCatalog,
  PlanOffer,
  SubscriptionChargeStatus,
  SubscriptionPeriod,
  SubscriptionPeriodStatus,
  SubscriptionStatus,
  VenueSubscription,
} from '../api/subscriptions';
import { ApiError } from '../api/client';

/**
 * Reglas de presentación de planes y suscripción.
 *
 * No compara nombres visibles: el identificador estable del plan (`free`,
 * `basic`, `premium`) es el único que se evalúa, igual que en la API. Tampoco
 * calcula importes: los precios por periodicidad, el prorrateo y el estado del
 * cobro llegan del servidor.
 */
export const FREE_PLAN_ID = 'free';

export const isFreePlan = (planId: string | null | undefined): boolean =>
  planId === FREE_PLAN_ID;

const day = (value: string): string => value.slice(0, 10);

export interface PromotionWindow {
  status: 'active' | 'inactive';
  startsAt: string;
  endsAt: string;
}

/** Promociones vigentes hoy: activas, ya iniciadas y sin vencer. */
export function activePromotions<T extends PromotionWindow>(
  promotions: readonly T[],
  today: string,
): T[] {
  return promotions.filter(
    (promotion) =>
      promotion.status === 'active' &&
      day(promotion.startsAt) <= today &&
      day(promotion.endsAt) >= today,
  );
}

/**
 * El aviso de mejora de plan solo aplica al plan efectivo Free y mientras la
 * sede no tenga una promoción vigente. Un plan de pago no ve el aviso.
 */
export function shouldShowUpgradeBanner(input: {
  planId: string | null | undefined;
  promotions: readonly PromotionWindow[];
  today: string;
}): boolean {
  return upgradeBannerVisible({
    planId: input.planId,
    activePromotions: activePromotions(input.promotions, input.today).length,
  });
}

/** Variante para cuando el número de promociones vigentes ya está calculado. */
export function upgradeBannerVisible(input: {
  planId: string | null | undefined;
  activePromotions: number;
}): boolean {
  return isFreePlan(input.planId) && input.activePromotions === 0;
}

export type PromotionsReadState = 'loading' | 'error' | 'ready';

/**
 * Aviso de mejora del inicio del panel.
 *
 * Solo el dueño de la sede lo ve, solo en el plan efectivo Free y solo cuando
 * las promociones se leyeron de la API y no hay ninguna vigente (`ready` con
 * `0`). Con el estado desconocido (`loading`/`error`) no se pinta: un fallo de
 * lectura no es prueba de que la sede no tenga promociones.
 */
export function planBannerVisible(input: {
  isOwner: boolean;
  planId: string | null | undefined;
  promotionsState: PromotionsReadState;
  activePromotions: number | null;
}): boolean {
  if (!input.isOwner) return false;
  if (input.promotionsState !== 'ready') return false;
  if (input.activePromotions === null) return false;
  return upgradeBannerVisible({
    planId: input.planId,
    activePromotions: input.activePromotions,
  });
}

export const PERIODICITY_LABEL: Record<Periodicity, string> = {
  monthly: 'mes',
  quarterly: 'trimestre',
  yearly: 'año',
};

export function periodicityLabel(periodicity: Periodicity): string {
  return PERIODICITY_LABEL[periodicity];
}

export function periodicityName(periodicity: Periodicity): string {
  switch (periodicity) {
    case 'quarterly':
      return 'Trimestral';
    case 'yearly':
      return 'Anual';
    default:
      return 'Mensual';
  }
}

/**
 * Clasifica el fallo de los endpoints de planes.
 *
 * `missing`: la API todavía no publica el endpoint (404/501) y la vista lo dice
 * sin inventar catálogo. `server`: respondió con un error técnico, así que
 * tampoco hay datos que mostrar y nunca se pinta el texto crudo del servidor.
 */
export function planEndpointFailure(error: unknown): 'missing' | 'server' | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 404 || error.status === 501) return 'missing';
  if (error.status >= 500) return 'server';
  return null;
}

/**
 * Importes del catálogo de suscripciones.
 *
 * La API publica precios en la unidad mínima **de la moneda**, y para COP esa
 * unidad es el peso (`49_900` son 49.900 COP), no el centavo. Por eso aquí no
 * se divide entre 100: reservas y planes COP comparten pesos enteros; se formatea el entero
 * tal cual lo envía la API.
 */
export function formatPlanAmount(minor: string): string {
  if (!/^\d+$/.test(minor)) return '—';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  })
    .format(Number(minor))
    // `es-CO` separa el símbolo con un espacio duro; el resto del panel usa
    // un espacio normal y las pruebas comparan el texto tal cual.
    .replace(/\u00a0/g, ' ');
}

/** Precio del plan para una periodicidad; `null` si la API no lo publica. */
export function planPriceFor(
  plan: Pick<PlanOffer, 'prices'>,
  periodicity: Periodicity,
): string | null {
  if (!plan.prices) return null;
  return plan.prices[periodicity] ?? null;
}

/** `0` es gratis; el resto se muestra con el formato de moneda del portal. */
export function planPriceLabel(
  plan: Pick<PlanOffer, 'prices'>,
  periodicity: Periodicity,
): string {
  const price = planPriceFor(plan, periodicity);
  if (price === null) return 'Consultar';
  if (price === '0') return 'Gratis';
  return `${formatPlanAmount(price)} / ${periodicityLabel(periodicity)}`;
}

/** Límites comerciales tal como los publica la API. */
export function planLimitLines(plan: Pick<PlanOffer, 'limits'>): string[] {
  const spaces = plan.limits.spaces;
  const bookings = plan.limits.monthlyBookings;
  return [
    spaces === 1 ? '1 cancha' : `${spaces} canchas`,
    `${bookings.toLocaleString('es-CO')} reservas al mes`,
  ];
}

/** Periodicidades con precio publicado para el plan. */
export function planPeriodicities(plan: Pick<PlanOffer, 'prices'>): Periodicity[] {
  if (!plan.prices) return [];
  const periods: Periodicity[] = ['monthly', 'quarterly', 'yearly'];
  return periods.filter((periodicity) => {
    const price = plan.prices?.[periodicity];
    return typeof price === 'string' && price.trim() !== '';
  });
}

/** Orden comercial del servidor (`tier`), no el precio ni el nombre. */
export function sortPlans(plans: readonly PlanOffer[]): PlanOffer[] {
  return [...plans].sort(
    (left, right) =>
      left.tier - right.tier || left.name.localeCompare(right.name, 'es'),
  );
}

export function findPlan(
  catalog: PlanCatalog | null | undefined,
  planId: string | null | undefined,
): PlanOffer | null {
  if (!catalog || !planId) return null;
  return catalog.plans.find((plan) => plan.id === planId) ?? null;
}

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  none: 'Sin suscripción',
  pending_payment: 'Pago pendiente',
  active: 'Activa',
  paused: 'En pausa',
  expired: 'Vencida',
};

export function subscriptionStatusLabel(status: SubscriptionStatus): string {
  return SUBSCRIPTION_STATUS_LABEL[status];
}

export const PERIOD_STATUS_LABEL: Record<SubscriptionPeriodStatus, string> = {
  pending: 'Pendiente',
  paid: 'Pagado',
  failed: 'Rechazado',
  expired: 'Vencido',
};

export const CHARGE_STATUS_LABEL: Record<SubscriptionChargeStatus, string> = {
  pending: 'Pendiente',
  approved: 'Aprobado',
  paid: 'Pagado',
  paid_unmatched: 'Pago en revisión',
  declined: 'Rechazado',
  failed: 'Fallido',
};

export function formatBillingDate(iso: string | null, timeZone = 'America/Bogota'): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone,
  }).format(date);
}

/** Importe y periodo de la suscripción; el importe lo manda la API. */
export function subscriptionAmountLabel(
  subscription: Pick<VenueSubscription, 'priceMinor' | 'periodicity'>,
): string {
  if (subscription.priceMinor === null) return 'Sin cobro';
  if (subscription.priceMinor === '0') return 'Gratis';
  if (!subscription.periodicity) return formatPlanAmount(subscription.priceMinor);
  return `${formatPlanAmount(subscription.priceMinor)} / ${periodicityLabel(subscription.periodicity)}`;
}

export interface PeriodLine {
  paymentDate?: string;
  id: string;
  title: string;
  detail: string;
  at: string;
}

/** Historial de períodos tal como lo publica la API, del más reciente al más viejo. */
export function periodLines(periods: readonly SubscriptionPeriod[], timeZone = 'America/Bogota'): PeriodLine[] {
  return [...periods]
    .sort((left, right) => right.startsAt.localeCompare(left.startsAt))
    .map((period) => ({
      id: period.id,
      at: period.startsAt,
      ...(period.paidAt ? {paymentDate: period.paidAt} : {}),
      title: `${formatBillingDate(period.startsAt, timeZone)} – ${formatBillingDate(period.endsAt, timeZone)}`,
      detail: `${formatPlanAmount(period.amountMinor)} · ${PERIOD_STATUS_LABEL[period.status]}`,
    }));
}

/** Un consentimiento revocado se muestra como revocado, no como pendiente. */
export function consentLabel(state: ConsentState): string {
  if (state.revokedAt) return 'revocado';
  return state.granted ? 'autorizado' : 'no autorizado';
}

export type CheckoutUnavailableReason =
  | 'free'
  | 'current'
  | 'missing'
  | 'unknown'
  | 'tier';

export interface CheckoutAvailability {
  available: boolean;
  reason: CheckoutUnavailableReason | null;
}

/**
 * Solo se ofrece cobrar un plan de pago que publique precio y que no sea el
 * plan contratado: el portal nunca simula un cobro ni inventa un importe.
 *
 * Con la suscripción sin leer (`subscriptionKnown: false`) no se ofrece nada:
 * no se puede saber si la sede ya la tiene y el alta duplicaría el cobro. El
 * estado queda "desconocido", nunca "libre".
 */
export function checkoutAvailability(input: {
  plan: PlanOffer | null | undefined;
  subscription: VenueSubscription | null | undefined;
  subscriptionKnown?: boolean;
}): CheckoutAvailability {
  const { plan, subscription, subscriptionKnown = true } = input;
  if (!plan) return { available: false, reason: 'missing' };
  if (!plan.prices || planPeriodicities(plan).length === 0) {
    return { available: false, reason: 'free' };
  }
  if (!subscriptionKnown) return { available: false, reason: 'unknown' };
  if (subscription?.planId === plan.id && subscription.status !== 'expired') {
    return { available: false, reason: 'current' };
  }
  return { available: true, reason: null };
}

/**
 * Ascender exige una suscripción activa y un plan de nivel superior: la API
 * prorratea el resto del ciclo. Descender se programa para el fin del ciclo.
 */
export function planTransition(
  plan: PlanOffer | null | undefined,
  subscription: VenueSubscription | null | undefined,
  currentTier: number | null,
): 'upgrade' | 'downgrade' | null {
  if (!plan || !subscription || subscription.status !== 'active') return null;
  if (currentTier === null) return null;
  if (plan.tier > currentTier) return 'upgrade';
  if (plan.tier < currentTier) return 'downgrade';
  return null;
}

export function subscriptionCanPayPending(
  subscription: Pick<VenueSubscription, 'status' | 'periods' | 'currentPeriod' | 'cancelAtPeriodEnd'> | null | undefined,
): boolean {
  if (!subscription) return false;
  if (subscription.status === 'pending_payment' || subscription.status === 'paused') return true;
  if (subscription.status !== 'active' || subscription.cancelAtPeriodEnd || !subscription.currentPeriod) return false;
  // El servidor materializa la renovación al vencer. Una deuda del contrato
  // anterior no debe habilitar una sesión de pago del ciclo actual.
  const end = Date.parse(subscription.currentPeriod.endsAt);
  return subscription.periods.some((period) =>
    (period.status === 'pending' || period.status === 'failed') &&
    !period.paidAt && Date.parse(period.startsAt) === end &&
    /^0*[1-9]\d*$/.test(period.amountMinor),
  );
}

/** El plan contratado solo se aplica cuando el webhook confirma el pago. */
export function awaitingProviderConfirmation(
  subscription: Pick<VenueSubscription, 'status' | 'effectivePlanId' | 'planId'> | null | undefined,
): boolean {
  if (!subscription) return false;
  if (subscription.status !== 'pending_payment') return false;
  return subscription.effectivePlanId !== subscription.planId;
}
