import type { Booking, BookingStatus, DayClose, EstablishmentCustomer, EstablishmentMembership, PaymentMethod } from '../../../../src/api/venue';

function booking(
  id: string,
  day: string,
  status: BookingStatus,
  paymentMethod: PaymentMethod,
  playerId: string,
): Booking {
  return {
    id,
    publicCode: `R-${id}`,
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId,
    createdByUserId: 'user-1',
    startsAt: `${day}T15:00:00.000Z`,
    endsAt: `${day}T16:00:00.000Z`,
    status,
    paymentMethod,
    totalMinor: '4500000',
    discountMinor: '0',
        currency: 'COP',
    expiresAt: null,
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-11-30T12:00:00.000Z',
  };
}

const bookings: Booking[] = [
  ...Array.from({ length: 8 }, (_, index) =>
    booking(`hoy-${index + 1}`, '2026-12-05', 'confirmed', 'cash', `player-${index + 1}`),
  ),
  booking('ayer-1', '2026-12-04', 'completed', 'transfer', 'player-9'),
  booking('ayer-2', '2026-12-04', 'cancelled', 'card', 'player-10'),
  booking('ayer-3', '2026-12-04', 'confirmed', 'transfer', 'player-11'),
  booking('ayer-4', '2026-12-04', 'no_show', 'cash', 'player-12'),
];

const names = [
  'Ana Uno',
  'Beto Dos',
  'Carla Tres',
  'Dani Cuatro',
  'Eva Cinco',
  'Fabi Seis',
  'Gabi Siete',
  'Hugo Ocho',
  'Ivan Nueve',
  'Julio Once',
  'Karla Doce',
  'Zoe Diez',
];

const customers: EstablishmentCustomer[] = names.map((name, index) => ({
  id: `player-${index + 1}`,
  displayName: name,
  email: `cliente${index + 1}@mock.test`,
  bookingsCount: [10, 9, 8, 7, 6, 5, 4, 3, 2, 2, 1, 2][index],
  lastBookingAt: '2026-12-05T12:00:00.000Z',
}));

const membership: EstablishmentMembership = {
  id: 'member-1',
  userId: 'user-1',
  establishmentId: 'est-1',
  status: 'active',
  user: { displayName: 'Laura Admin', email: 'laura@mock.test' },
  groups: [{ slug: 'owner', name: 'Propietario' }],
};

export const dayCloses: DayClose[] = [
  {
    id: 'close-1',
    establishmentId: 'est-1',
    date: '2026-12-04',
    closedAt: '2026-12-05T02:00:00.000Z',
    closedByUserId: 'user-1',
    reopenedAt: null,
    reopenedByUserId: null,
    bookingsCount: 4,
    noShowCount: 1,
    cancelledCount: 1,
    totalMinor: '241000000',
    // Agregado de turnos que envía `day-close.service.ts`: dos turnos, con
    // ajustes negativos y ninguno abierto al cerrar.
    shiftsCount: 2,
    shiftsTotalMinor: '20000000',
    shiftAdjustmentsMinor: '-200000',
    openShiftsCount: 0,
    currency: 'COP',
    spaceTotals: [],
  },
];

export const readyQuery = <T,>(data: T) => ({
  data,
  isPending: false,
  isError: false,
  isSuccess: true,
  isFetching: false,
  error: null,
});

export function baseVenueData(overrides: Record<string, unknown> = {}) {
  return {
    venue: { id: 'est-1', name: 'Sede Norte' },
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    establishmentId: 'est-1',
    courts: [
      {
        id: 'space-1',
        establishmentId: 'est-1',
        name: 'Cancha Norte',
        status: 'active',
        image: 'cancha.jpg',
        sport: 'padel',
      },
    ],
    courtCount: 1,
    courtsStatus: 'ready',
    timeZone: 'America/Bogota',
    currency: 'COP',
    today: '2026-12-05',
    detail: readyQuery({ id: 'est-1' }),
    bookings: readyQuery(bookings),
    customers: readyQuery(customers),
    memberships: readyQuery([membership]),
    dayCloses: readyQuery(dayCloses),
    ...overrides,
  };
}

export const mockEstablishmentId = 'est-1';

export const mockToday = '2026-12-05';

export const makeFechaInput = () => ({
  target: { value: '2026-12-04' },
});

export const makePagoInput = () => ({
  target: { value: 'transfer' },
});

export const makeEstadoInput = () => ({
  target: { value: 'completed' },
});

export const makeFechaInput2 = () => ({ target: { value: '' } });

export const makePagoInput2 = () => ({ target: { value: 'all' } });

export const makePagoInput3 = () => ({
  target: { value: 'cash' },
});

export const mockId = 'close-hoy';

export const makeConfirmedEntry = () => ({
  bookingId: 'ledger-1',
  publicCode: 'L-1',
  espacio: { id: 'space-9', name: 'Cancha Ledger' },
  jugador: { id: 'player-9', displayName: 'Cliente Ledger' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  totalMinor: '4500000',
  discountMinor: '0',
  currency: 'COP' as const,
  cancelledAt: null,
});

export const makeConfirmedEntry2 = () => ({
  bookingId: 'ledger-2',
  publicCode: 'L-2',
  espacio: { id: 'space-9', name: 'Cancha Ledger' },
  jugador: { id: 'player-9', displayName: 'Cliente Ledger' },
  startsAt: '2026-12-04T15:00:00.000Z',
  endsAt: '2026-12-04T16:00:00.000Z',
  status: 'confirmed' as const,
  paymentMethod: 'cash' as const,
  // 45.000 cobrados sobre 50.000: el original viaja en `discountMinor`.
  totalMinor: '4500000',
  discountMinor: '500000',
  currency: 'COP' as const,
  cancelledAt: null,
});

export const makeLedgerUnavailableError = () => ({
  status: 500,
  code: 'LEDGER_UNAVAILABLE' as const,
  message: 'No se pudo cargar el recaudo.',
});

export const makeDayHasOpenShiftsError = () => ({
  status: 409,
  code: 'DAY_HAS_OPEN_SHIFTS' as const,
  message: 'El día tiene turnos abiertos.',
});

export const makeBaseVenueData = () => ({
  establishmentId: 'est-2',
  venue: { id: 'est-2', name: 'Sede Sur' },
  venues: [{ id: 'est-2', name: 'Sede Sur' }],
});

export const makeBaseVenueData2 = () => ({ today: '2026-12-06' });

export const makeBaseVenueData3 = () => ({
  establishmentId: null,
  venue: null,
  venues: [],
  today: null,
  bookings: readyQuery([]),
  customers: readyQuery([]),
  memberships: readyQuery([]),
  dayCloses: readyQuery([]),
});

export const sampleData = {
  panelEst1ReportesRoute: '/panel/est-1/reportes',
} as const;
