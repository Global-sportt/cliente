export const base = {
  venues: [
    {
      id: 'e1',
      name: 'Cancha La Estrella',
      slug: 'estrella',
      active: true,
      href: '/panel/e1/espacios',
      city: 'Barranquilla',
      courts: 3,
      reservations: 24,
      pending: false,
      failed: false,
    },
    {
      id: 'e2',
      name: 'Cancha Villa Deportiva',
      slug: 'villa',
      active: true,
      href: '/panel/e2/espacios',
      city: 'Barranquilla',
      courts: 2,
      reservations: 18,
      pending: false,
      failed: false,
    },
  ],
  totals: {
    state: 'ready' as const,
    reservations: 42,
    income: { COP: 498750000n },
    currency: 'COP',
    mixedCurrency: false,
    reservationTrend: 15,
    incomeTrend: 22,
  },
  activity: [
    {
      id: 'b1:created',
      kind: 'booking' as const,
      title: 'Nueva reserva en Cancha 1',
      venue: 'Cancha La Estrella',
      at: new Date().toISOString(),
    },
  ],
  activityState: 'ready' as const,
  content: {
    promotionsActive: 3,
    codesCreated: 5,
    news: [],
    promotions: [],
  },
  promotions: {
    state: 'ready' as const,
    active: 3,
    codes: 5,
    feed: [],
  },
  role: { owner: true, staff: false },
  hasVenues: true,
  pending: false,
  error: false,
};

export const mockEstablishmentId = 'e1';

export const makePlan = () => ({ id: 'premium', name: 'Premium' });

export const makeCapabilities = () => (['plans.promotions']);

export const makeUseOwnerDashboardResponse = () => ({
  ...base,
  totals: {
    ...base.totals,
    state: 'error' as const,
    reservations: null,
    income: null,
    reservationTrend: null,
    incomeTrend: null,
  },
  activityState: 'error',
  activity: [],
});

export const makeFeed = () => ([
  {
    id: 'p1',
    name: 'Noche de fútbol',
    description: 'Dos horas al precio de una.',
    spaceName: 'Cancha 1',
    discountPercentage: 20,
    startsAt: '2026-12-01T05:00:00.000Z',
    endsAt: '2026-12-31T04:59:59.999Z',
    createdAt: '2026-12-01T10:00:00.000Z',
    timeZone: 'America/Bogota' as const,
    venueName: 'Cancha La Estrella',
  },
]);

export const makePlan2 = () => ({ id: 'free', name: 'Free' });

export const makeRole = () => ({ owner: false, staff: true });

export const makeUseOwnerDashboardResponse2 = () => ({ ...base, role: { owner: false, staff: true } });

export const sampleData = {
  total: 1,
} as const;
