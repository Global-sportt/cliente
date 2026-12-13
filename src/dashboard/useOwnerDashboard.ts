
import { useQueries } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  discountKeys,
  listDiscountCodes,
  listPromotions as fetchVenuePromotions,
  type Promotion as VenuePromotion,
} from '../api/discounts';
import {
  establishmentKeys,
  fetchEstablishment,
} from '../api/establishments';
import { fetchTenantBookings, venueKeys } from '../api/venue';
import {
  fetchVenueNews,
  newsKeys,
  type NewsItem as ApiNewsItem,
} from '../api/news';
import { buildActivityFeed, type ActivityItem } from './activityFeed';
import { addIncome, monthPrefixShift, periodTotals, trendPercent } from './ownerMetrics';

import { useOwnerCourts } from './useOwnerCourts';
import { dateInTimeZone } from './venueTime';

/** Fecha local `YYYY-MM-DD` de hoy, sin depender del store de demostración. */
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export type DashboardState = 'loading' | 'error' | 'ready';

/**
 * Una promoción cuenta como activa solo si la API la marca activa y el
 * instante actual cae dentro de su vigencia; el servidor no expone un
 * "vigente ahora", así que el corte se hace aquí con las fechas que él guarda.
 */
function isPromotionLive(promotion: VenuePromotion, now: number): boolean {
  if (!promotion.active) return false;
  if (promotion.startsAt && Date.parse(promotion.startsAt) > now) return false;
  if (promotion.endsAt && Date.parse(promotion.endsAt) < now) return false;
  return true;
}

/**
 * Última noticia publicada por sede, tal como la sirve
 * `GET /establishments/:id/news`. El inicio no siembra contenido local.
 */
export interface DashboardNewsItem extends ApiNewsItem {
  venueName: string;
  /** Fecha local de la sede, para pintar la vigencia en su calendario. */
  today: string;
}

export interface DashboardContent {
  news: DashboardNewsItem[];
}

/** Promoción vigente de la API (`src/modules/discounts`), ya con su sede. */
export interface DashboardPromotion {
  id: string;
  name: string;
  description: string | null;
  /** Cancha a la que aplica; `null` es toda la sede. */
  spaceName: string | null;
  discountPercentage: number | null;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  /** Zona de la sede, para pintar la vigencia en su calendario local. */
  timeZone: string;
  venueName: string;
}

export interface DashboardPromotions {
  state: DashboardState;
  /** Promociones vigentes ahora en todas las sedes; `null` si no es confiable. */
  active: number | null;
  /** Códigos de descuento creados en todas las sedes; `null` si no es confiable. */
  codes: number | null;
  /** Las tres promociones vigentes más recientes, para el feed del inicio. */
  feed: DashboardPromotion[];
}

export interface DashboardVenue {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  href: string;
  /** Ciudad de la sede desde su detalle; `null` si la API no la tiene. */
  city: string | null;
  /** `null` mientras las canchas no estén resueltas. */
  courts: number | null;
  /** `null` mientras las reservas de esa sede no estén resueltas. */
  reservations: number | null;
  pending: boolean;
  failed: boolean;
}

export interface DashboardTotals {
  state: DashboardState;
  reservations: number | null;
  /** Ingresos del mes por moneda; `null` si el total no es confiable. */
  income: Record<string, bigint> | null;
  currency: string | null;
  mixedCurrency: boolean;
  reservationTrend: number | null;
  incomeTrend: number | null;
}

/**
 * Tablero del dueño: agrega todas sus sedes.
 *
 * El panel de sede (`useVenueData`) resuelve una sola sede activa. Este hook
 * consulta las reservas de cada membresía con las mismas claves de caché que
 * el resto del panel, así que cambiar de página no duplica tráfico. Si una
 * sede falla, no se publica un total parcial: los KPI pasan a `error` y las
 * tarjetas conservan el estado de cada sede.
 */
export function useOwnerDashboard() {
  const owner = useOwnerCourts();
  const venues = owner.venues;

  const details = useQueries({
    queries: venues.map((venue) => ({
      queryKey: establishmentKeys.detail(venue.id),
      queryFn: () => fetchEstablishment(venue.id),
      retry: shouldRetry,
    })),
  });

  const bookings = useQueries({
    queries: venues.map((venue) => ({
      queryKey: venueKeys.bookings(venue.id),
      queryFn: () => fetchTenantBookings(venue.id),
      retry: shouldRetry,
    })),
  });

  // Promociones y códigos salen de la API de descuentos de cada sede; el inicio
  // nunca inventa cifras: si la consulta falla o no hay permiso, el KPI queda
  // sin dato en lugar de mostrar un número de demostración.
  const promotions = useQueries({
    queries: venues.map((venue) => ({
      queryKey: discountKeys.promotions(venue.id),
      queryFn: () => fetchVenuePromotions(venue.id),
      retry: shouldRetry,
    })),
  });

  const discountCodes = useQueries({
    queries: venues.map((venue) => ({
      queryKey: discountKeys.codes(venue.id),
      queryFn: () => listDiscountCodes(venue.id),
      retry: shouldRetry,
    })),
  });

  // Últimas noticias por HTTP: cada sede publica las suyas y el inicio muestra
  // lo visible en el portal, sin contenido de demostración.
  const news = useQueries({
    queries: venues.map((venue) => ({
      queryKey: newsKeys.venue(venue.id, { limit: 3 }),
      queryFn: () => fetchVenueNews(venue.id, { limit: 3 }),
      retry: shouldRetry,
    })),
  });

  const content: DashboardContent = (() => {
    const items: DashboardNewsItem[] = [];

    venues.forEach((venue, index) => {
      // Cada sede puede estar en otra zona horaria: la vigencia se evalúa con
      // la fecha local de esa sede, no con la del navegador.
      const timeZone = details[index]?.data?.timezone;
      const venueToday = timeZone ? dateInTimeZone(timeZone) : todayKey();

      for (const item of news[index]?.data?.items ?? []) {
        items.push({ ...item, venueName: venue.name, today: venueToday });
      }
    });

    items.sort((left, right) => right.publishedAt.localeCompare(left.publishedAt));

    return { news: items.slice(0, 3) };
  })();

  const discountsPending =
    promotions.some((query) => query.isPending) ||
    discountCodes.some((query) => query.isPending);
  const discountsFailed =
    promotions.some((query) => query.isError) ||
    discountCodes.some((query) => query.isError);

  const promotionsState: DashboardState =
    venues.length === 0
      ? owner.pendingEstablishments
        ? 'loading'
        : owner.establishmentsError
          ? 'error'
          : 'ready'
      : discountsPending
        ? 'loading'
        : discountsFailed
          ? 'error'
          : 'ready';

  const now = Date.now();
  const promotionFeed: DashboardPromotion[] = [];
  let promotionsActive = 0;
  let codesCreated = 0;

  if (promotionsState === 'ready') {
    venues.forEach((venue, index) => {
      const timeZone = details[index]?.data?.timezone ?? 'UTC';
      const codes = discountCodes[index]?.data ?? [];
      codesCreated += codes.length;

      for (const item of promotions[index]?.data ?? []) {
        if (!isPromotionLive(item, now)) continue;
        promotionsActive += 1;
        promotionFeed.push({
          id: item.id,
          name: item.name,
          description: item.description,
          spaceName: item.space?.name ?? null,
          discountPercentage: item.discountCode?.percentage ?? null,
          startsAt: item.startsAt,
          endsAt: item.endsAt,
          createdAt: item.createdAt,
          timeZone,
          venueName: venue.name,
        });
      }
    });
  }

  promotionFeed.sort((left, right) => right.createdAt.localeCompare(left.createdAt));

  const promotionsSummary: DashboardPromotions = {
    state: promotionsState,
    active: promotionsState === 'ready' ? promotionsActive : null,
    codes: promotionsState === 'ready' ? codesCreated : null,
    feed: promotionFeed.slice(0, 3),
  };

  const perVenue = venues.map((venue, index) => {
    const detail = details[index];
    const list = bookings[index];
    const timeZone = detail.data?.timezone ?? null;
    const month = timeZone ? dateInTimeZone(timeZone).slice(0, 7) : null;

    return {
      index,
      venue,
      timeZone,
      current:
        month && timeZone && list.data
          ? periodTotals(list.data, timeZone, month)
          : null,
      previous:
        month && timeZone && list.data
          ? periodTotals(list.data, timeZone, monthPrefixShift(month, -1))
          : null,
      detailPending: detail.isPending,
      detailFailed: detail.isError,
      bookingsPending: list.isPending,
      bookingsFailed: list.isError,
    };
  });

  const loading =
    owner.pendingEstablishments ||
    owner.courtsStatus === 'loading' ||
    perVenue.some((item) => item.detailPending || item.bookingsPending);
  const failed =
    owner.establishmentsError ||
    perVenue.some((item) => item.detailFailed || item.bookingsFailed);
  const complete =
    venues.length > 0 &&
    perVenue.every((item) => item.current !== null && item.previous !== null);

  const totalsState: DashboardState =
    venues.length === 0
      ? owner.pendingEstablishments
        ? 'loading'
        : owner.establishmentsError
          ? 'error'
          : 'ready'
      : loading
        ? 'loading'
        : failed || !complete
          ? 'error'
          : 'ready';

  let reservations = 0;
  let previousReservations = 0;
  const income: Record<string, bigint> = {};
  const previousIncome: Record<string, bigint> = {};
  const currencies = new Set<string>();

  if (totalsState === 'ready') {
    for (const item of perVenue) {
      reservations += item.current!.reservations;
      previousReservations += item.previous!.reservations;
      addIncome(income, item.current!.incomeByCurrency);
      addIncome(previousIncome, item.previous!.incomeByCurrency);

      const currency = details[item.index]?.data?.currency;
      if (currency) currencies.add(currency);
    }
  }

  const currencyList = [...currencies];
  const currency = currencyList.length === 1 ? currencyList[0] : null;

  const totals: DashboardTotals = {
    state: totalsState,
    reservations: totalsState === 'ready' ? reservations : null,
    income: totalsState === 'ready' ? income : null,
    currency,
    mixedCurrency: currencyList.length > 1,
    reservationTrend:
      totalsState === 'ready'
        ? trendPercent(reservations, previousReservations)
        : null,
    incomeTrend:
      totalsState === 'ready' && currency
        ? trendPercent(income[currency] ?? 0n, previousIncome[currency] ?? 0n)
        : null,
  };

  const cards: DashboardVenue[] = perVenue.map((item) => ({
    id: item.venue.id,
    name: item.venue.name,
    slug: item.venue.slug,
    active: item.venue.status === 'active',
    href: `/panel/${item.venue.id}/espacios`,
    city: details[item.index]?.data?.city ?? null,
    courts:
      owner.courtsStatus === 'ready'
        ? owner.courts.filter((court) => court.establishmentId === item.venue.id)
            .length
        : null,
    reservations: item.current?.reservations ?? null,
    pending: item.detailPending || item.bookingsPending,
    failed: item.detailFailed || item.bookingsFailed,
  }));

  const loaded = perVenue.filter(
    (item) => !item.bookingsFailed && bookings[item.index].data,
  );

  const activity: ActivityItem[] = buildActivityFeed(
    loaded.map((item) => ({
      id: item.venue.id,
      name: item.venue.name,
      bookings: bookings[item.index].data ?? [],
      spaces: owner.courts
        .filter((court) => court.establishmentId === item.venue.id)
        .map((court) => ({ id: court.id, name: court.name })),
    })),
  );

  const activityPending =
    owner.courtsStatus === 'loading' || perVenue.some((item) => item.bookingsPending);
  const activityState: DashboardState = activityPending
    ? 'loading'
    : perVenue.some((item) => item.bookingsFailed)
      ? 'error'
      : 'ready';

  return {
    venues: cards,
    totals,
    activity,
    activityState,
    content,
    promotions: promotionsSummary,
    /** Rol del usuario en la plataforma; el checklist de inicio es del dueño. */
    role: { owner: owner.owner, staff: owner.staff },
    hasVenues: venues.length > 0,
    pending: owner.pendingEstablishments,
    error: owner.establishmentsError,
  };
}
