import { useEffect } from 'react';
import { useQueries } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import {
  establishmentKeys,
  fetchEstablishment,
} from '../api/establishments';
import { fetchVenueNews, newsKeys, type NewsItem } from '../api/news';
import { fetchTenantBookings, venueKeys } from '../api/venue';
import {
  contentState,
  MOCK_CITY,
  todayKey,
  type Promotion,
} from '../mocks/ownerContent';
import {
  ensureOwnerContent,
  listPromoCodes,
  listPromotions,
} from '../mocks/ownerContentStore';
import { buildActivityFeed, type ActivityItem } from './activityFeed';
import { addIncome, monthPrefixShift, periodTotals, trendPercent } from './ownerMetrics';
import { useOwnerCourts } from './useOwnerCourts';
import { dateInTimeZone } from './venueTime';

export type DashboardState = 'loading' | 'error' | 'ready';

/** Una sola página corta: el tablero solo enseña la última noticia por sede. */
const DASHBOARD_NEWS_QUERY = { limit: 3 } as const;

export interface DashboardContent {
  promotionsActive: number;
  codesCreated: number;
  news: Array<NewsItem & { venueName: string }>;
  promotions: Array<Promotion & { venueName: string; today: string }>;
}

export interface DashboardVenue {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  href: string;
  /** Ciudad de demostración hasta que la API exponga `establishment.city`. */
  city: string;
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

  // Noticias de cada sede desde el API (`GET /establishments/:id/news`). El
  // tablero solo muestra un avance: si una sede falla, su noticia no se pinta
  // y el resto del tablero sigue igual (las noticias no son un KPI).
  const newsPage = useQueries({
    queries: venues.map((venue) => ({
      queryKey: newsKeys.venue(venue.id, DASHBOARD_NEWS_QUERY),
      queryFn: () => fetchVenueNews(venue.id, DASHBOARD_NEWS_QUERY),
      retry: shouldRetry,
    })),
  });

  // Promociones y códigos siguen en el store local (la API no los expone).
  const venueIds = venues.map((venue) => venue.id).join(',');

  useEffect(() => {
    for (const venue of venues) ensureOwnerContent(venue.id);
  }, [venueIds]);

  const today = todayKey();
  const content = (() => {
    const news: Array<NewsItem & { venueName: string }> = [];
    const promotions: Array<Promotion & { venueName: string; today: string }> = [];
    let promotionsActive = 0;
    let codesCreated = 0;

    venues.forEach((venue, index) => {
      // Cada sede puede estar en otra zona horaria: la vigencia se evalúa con
      // la fecha local de esa sede, no con la del navegador.
      const timeZone = details[index]?.data?.timezone;
      const venueToday = timeZone ? dateInTimeZone(timeZone) : today;

      for (const item of newsPage[index]?.data?.items ?? []) {
        news.push({ ...item, venueName: venue.name });
      }
      for (const item of listPromotions(venue.id)) {
        promotions.push({ ...item, venueName: venue.name, today: venueToday });
        if (contentState(item.status, item.endsAt, venueToday) === 'active') {
          promotionsActive += 1;
        }
      }
      codesCreated += listPromoCodes(venue.id).length;
    });

    news.sort((left, right) => right.publishedAt.localeCompare(left.publishedAt));
    promotions.sort((left, right) =>
      right.createdAt.localeCompare(left.createdAt),
    );

    return {
      promotionsActive,
      codesCreated,
      news: news.slice(0, 3),
      promotions: promotions.slice(0, 3),
    };
  })();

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
    city: MOCK_CITY,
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
    hasVenues: venues.length > 0,
    pending: owner.pendingEstablishments,
    error: owner.establishmentsError,
  };
}
