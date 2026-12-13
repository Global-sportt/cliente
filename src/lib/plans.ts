import type {
  BillingPeriodicity,
  CheckoutConsentSupport,
  PlanCatalog,
  PlanOffer,
  SubscriptionHistoryEntry,
  SubscriptionStatus,
  VenueSubscription,
} from '../api/subscriptions';
import { ApiError } from '../api/client';
import { formatMinor } from '../dashboard/model';

/**
 * Reglas de presentación de planes y suscripción.
 *
 * No compara nombres visibles: el identificador estable del plan (`free`,
 * `basic`, `premium`…) es el único que se evalúa, igual que en la API.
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
 * El aviso de mejora de plan solo aplica a la capa gratuita y mientras la sede
 * no tenga una promoción vigente. Cualquier otro plan no ve el aviso.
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

export function periodicityLabel(periodicity: BillingPeriodicity): string {
  return periodicity === 'yearly' ? 'año' : 'mes';
}

export function periodicityName(periodicity: BillingPeriodicity): string {
  return periodicity === 'yearly' ? 'Anual' : 'Mensual';
}

/**
 * Clasifica el fallo de los endpoints provisionales de planes.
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

/** `0` es gratis; el resto se muestra con el formato de moneda del portal. */
export function planPriceLabel(plan: Pick<PlanOffer, 'priceMinor' | 'periodicity'>): string {
  if (plan.priceMinor === '0') return 'Gratis';
  return `${formatMinor(plan.priceMinor)} / ${periodicityLabel(plan.periodicity)}`;
}

export function sortPlans(plans: readonly PlanOffer[]): PlanOffer[] {
  return [...plans].sort((a, b) => {
    const priceA = BigInt(a.priceMinor);
    const priceB = BigInt(b.priceMinor);
    if (priceA !== priceB) return priceA < priceB ? -1 : 1;
    return a.name.localeCompare(b.name, 'es');
  });
}

export function findPlan(
  catalog: PlanCatalog | null | undefined,
  planId: string | null | undefined,
): PlanOffer | null {
  if (!catalog || !planId) return null;
  return catalog.plans.find((plan) => plan.id === planId) ?? null;
}

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  active: 'Activa',
  paused: 'En pausa',
  past_due: 'Pago pendiente',
  cancelled: 'Cancelada',
};

export function subscriptionStatusLabel(status: SubscriptionStatus): string {
  return SUBSCRIPTION_STATUS_LABEL[status];
}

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
  subscription: Pick<VenueSubscription, 'amountMinor' | 'periodicity'>,
): string {
  if (subscription.amountMinor === '0') return 'Gratis';
  return `${formatMinor(subscription.amountMinor)} / ${periodicityLabel(subscription.periodicity)}`;
}

export interface HistoryLine {
  id: string;
  at: string;
  title: string;
  detail: string;
}

export function historyLines(
  history: readonly SubscriptionHistoryEntry[],
  planName: (planId: string) => string = (planId) => planId,
): HistoryLine[] {
  return [...history]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((entry) => {
      const from = entry.fromPlanId ? planName(entry.fromPlanId) : null;
      const to = entry.toPlanId ? planName(entry.toPlanId) : null;
      switch (entry.type) {
        case 'plan_change':
          return {
            id: entry.id,
            at: entry.at,
            title: 'Cambio de plan',
            detail: from && to ? `De ${from} a ${to}` : (to ?? from ?? 'Plan actualizado'),
          };
        case 'paused':
          return { id: entry.id, at: entry.at, title: 'Pausa', detail: 'La suscripción quedó en pausa.' };
        case 'resumed':
          return {
            id: entry.id,
            at: entry.at,
            title: 'Reactivación',
            detail: 'La suscripción volvió a estar activa.',
          };
        case 'cancelled':
          return {
            id: entry.id,
            at: entry.at,
            title: 'Cancelación',
            detail: 'La suscripción se canceló.',
          };
        default:
          return {
            id: entry.id,
            at: entry.at,
            title: 'Alta del plan',
            detail: to ? `Plan ${to}` : 'Suscripción creada.',
          };
      }
    });
}

/** Solo datos enmascarados: marca y últimos cuatro dígitos. */
export function maskedPaymentMethodLabel(
  method: VenueSubscription['paymentMethod'],
): string | null {
  if (!method) return null;
  const brand = method.brand.trim();
  const capitalized = brand.charAt(0).toUpperCase() + brand.slice(1).toLowerCase();
  const expiry =
    method.expMonth && method.expYear
      ? ` · vence ${String(method.expMonth).padStart(2, '0')}/${String(method.expYear).slice(-2)}`
      : '';
  return `${capitalized} •••• ${method.last4}${expiry}`;
}

export type CheckoutUnavailableReason =
  | 'free'
  | 'current'
  | 'unsupported'
  | 'missing';

export interface CheckoutAvailability {
  available: boolean;
  reason: CheckoutUnavailableReason | null;
}

/**
 * El checkout solo se ofrece si la API declara soporte y el plan elegido es de
 * pago y distinto al actual. Nunca se simula un cobro desde el portal.
 */
export function checkoutAvailability(input: {
  catalog: PlanCatalog | null | undefined;
  plan: PlanOffer | null | undefined;
  subscription: VenueSubscription | null | undefined;
}): CheckoutAvailability {
  const { catalog, plan, subscription } = input;
  if (!plan || !catalog) return { available: false, reason: 'missing' };
  if (plan.priceMinor === '0') return { available: false, reason: 'free' };
  if (subscription && subscription.planId === plan.id && subscription.status !== 'cancelled') {
    return { available: false, reason: 'current' };
  }
  if (!catalog.checkout.supported) return { available: false, reason: 'unsupported' };
  return { available: true, reason: null };
}

export interface ConsentOption {
  id: keyof CheckoutConsentSupport;
  label: string;
  detail: string;
}

/**
 * Consentimientos separados, y solo los que la API soporta. El cobro automático
 * se presenta como revocable porque la API expone pausa y cambio de plan.
 */
export function consentOptions(support: CheckoutConsentSupport): ConsentOption[] {
  const options: ConsentOption[] = [];
  if (support.savedCard) {
    options.push({
      id: 'savedCard',
      label: 'Guardar la tarjeta para próximos cobros',
      detail: 'La pasarela guarda la tarjeta; el portal solo verá la marca y los últimos dígitos.',
    });
  }
  if (support.autoCharge) {
    options.push({
      id: 'autoCharge',
      label: 'Autorizar el cobro automático',
      detail: 'Puedes revocarlo cuando quieras pausando la suscripción o cambiando de plan.',
    });
  }
  return options;
}

export function subscriptionCanPause(
  subscription: Pick<VenueSubscription, 'status'> | null | undefined,
): boolean {
  return subscription?.status === 'active';
}

export function subscriptionCanResume(
  subscription: Pick<VenueSubscription, 'status'> | null | undefined,
): boolean {
  return subscription?.status === 'paused';
}

/** Solo se envían consentimientos que la API soporta y el usuario marcó. */
export function acceptedConsents(
  support: CheckoutConsentSupport,
  selected: Partial<Record<keyof CheckoutConsentSupport, boolean>>,
): CheckoutConsentSupport {
  return {
    savedCard: support.savedCard && selected.savedCard === true,
    autoCharge: support.autoCharge && selected.autoCharge === true,
  };
}
