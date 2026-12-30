import type { Booking, EstablishmentCustomer, PaymentMethod } from '../../../../src/api/venue';

export function booking(
  index: number,
  status: Booking['status'],
  paymentMethod: PaymentMethod = 'cash',
  playerId = 'player-1',
): Booking {
  const day = String(5 + (index % 2)).padStart(2, '0');
  const hour = String(10 + index).padStart(2, '0');
  return {
    id: `bk-${index}`,
    publicCode: `R-${index}`,
    establishmentId: 'est-1',
    spaceId: 'c1',
    playerId,
    createdByUserId: 'user-1',
    startsAt: `2026-12-${day}T${hour}:00:00.000Z`,
    endsAt: `2026-12-${day}T${hour}:30:00.000Z`,
    status,
    paymentMethod,
    totalMinor: '45000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
  };
}

export const bookings: Booking[] = [
  ...Array.from({ length: 8 }, (_, index) =>
    booking(index + 1, index === 0 ? 'pending_payment' : 'confirmed', 'cash', index === 0 ? 'player-2' : 'player-1'),
  ),
  booking(9, 'completed', 'card'),
  booking(10, 'no_show', 'transfer'),
  booking(11, 'cancelled'),
];

const customers: EstablishmentCustomer[] = [
  {
    id: 'player-1',
    displayName: 'Ana Pérez',
    email: 'ana@mock.test',
    phone: '+57 300 123 4567',
    bookingsCount: 3,
    lastBookingAt: '2026-12-05T12:00:00.000Z',
  },
];

export const slots = [
  {
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
    priceMinor: '45000',
    currency: 'COP',
    available: true,
  },
  {
    startsAt: '2026-12-05T16:00:00.000Z',
    endsAt: '2026-12-05T17:00:00.000Z',
    priceMinor: '45000',
    currency: 'COP',
    available: true,
  },
  {
    startsAt: '2026-12-05T17:00:00.000Z',
    endsAt: '2026-12-05T18:00:00.000Z',
    priceMinor: '45000',
    currency: 'COP',
    available: false,
  },
];

const readyQuery = <T>(data: T) => ({
  data,
  isPending: false,
  isError: false,
  isSuccess: true,
  error: null,
});

export function baseData(overrides: Record<string, unknown> = {}) {
  return {
    establishmentId: 'est-1',
    today: '2026-12-05',
    timeZone: 'America/Bogota',
    currency: 'COP',
    venues: [{ id: 'est-1', name: 'Sede Norte' }],
    venue: { id: 'est-1', name: 'Sede Norte' },
    courts: [
      {
        id: 'c1',
        establishmentId: 'est-1',
        name: 'Cancha Norte',
        status: 'active',
        image: 'cancha.jpg',
        sport: 'padel',
      },
    ],
    courtsStatus: 'ready',
    courtCount: 1,
    bookings: readyQuery(bookings),
    customers: readyQuery(customers),
    memberships: readyQuery([]),
    pendingEstablishments: false,
    ...overrides,
  };
}

export const makeItemsAndNextCursor = () => ({ items: [], nextCursor: null, hasMore: false });

export const mockNextCursor = 'page-2';

export const makeSpaceAvailabilityResponse = () => ({
  date: '2026-12-05',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
  spaceId: 'c1',
  slots,
});

export const makeCreditFromBookingResponse = () => ({
  id: 'cr-1',
  balanceMinor: '45000',
});

export const makeBookingNotCreditableError = () => ({
  status: 409,
  code: 'BOOKING_NOT_CREDITABLE' as const,
  message: 'La reserva ya está cobrada con tarjeta; no deja saldo pendiente.',
  details: { reason: 'CARD_PAYMENT_ALREADY_PAID' as const },
});

export const makeInput = () => ({ target: { value: 'c1' } });

export const makeInput2 = () => ({ target: { value: 'player-1' } });

export const makeCardPaymentTotalRequiredError = () => ({
  status: 422,
  code: 'CARD_PAYMENT_TOTAL_REQUIRED' as const,
  message: 'El total a cobrar con tarjeta debe ser mayor que cero.',
});

export const makeCodigoDeDescuentoInput = () => ({
  target: { value: ' VERANO10 ' },
});

export const makeCodigoDeDescuentoInput2 = () => ({
  target: { value: 'VERANO10' },
});

export const mockDate = '2026-12-05';

export const mockSpaceId = 'c1';

export const mockId = 'second-user';

export const mockAccessToken = 'tok';

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'second@example.test';

export const mockPassword = 'password';

export const mockBooking = 'confirmed';

export const makeSlotTakenError = () => ({
  status: 409,
  code: 'SLOT_TAKEN' as const,
  message: 'La franja ya no está disponible.',
  details: {
    spaceId: 'c1',
    alternatives: [
      {
        startsAt: '2026-12-05T16:00:00.000Z',
        endsAt: '2026-12-05T17:00:00.000Z',
        priceMinor: '45000',
        currency: 'COP' as const,
      },
    ],
  },
});

export const makeSlotTakenError2 = () => ({
  status: 409,
  code: 'SLOT_TAKEN' as const,
  message: 'La franja ya no está disponible.',
  details: {
    spaceId: 'c1',
    alternatives: [
      {
        startsAt: '2026-12-05T17:00:00.000Z',
        endsAt: '2026-12-05T18:00:00.000Z',
        priceMinor: '45000',
        currency: 'COP' as const,
      },
    ],
  },
});

export const makeSlotTakenError3 = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'SLOT_TAKEN' as const,
    message: 'La franja ya no está disponible.',
    details: {
      spaceId: 'c1',
      alternatives: [
        {
          startsAt: '2026-12-05T16:00:00.000Z',
          endsAt: '2026-12-05T17:00:00.000Z',
          priceMinor: '45000',
          currency: 'COP' as const,
        },
      ],
    },
  },
});

export const mockBooking2 = 'pending_payment';

export const mockBooking3 = 'card';

export const mockAvailability = 'est-1';

export const makeInput3 = () => ({ target: { value: '' } });

export const makeEstablishmentBookingsResponse = () => ({
  items: [],
  nextCursor: null,
  hasMore: false,
});

export const makeBadRequestError = () => ({
  status: 400,
  code: 'BAD_REQUEST' as const,
  message: 'sin conexión',
});

export const sampleData = {
  bookingValue: 99,
  zero: 0,
  pickSlotValue: 1,
  timezone: 'America/Bogota',
  currency: 'COP',
  pickSlotValue2: 2,
  bookingValue2: 12,
  panelEst1ReservasRoute: '/panel/est-1/reservas?reserva=bk-12',
} as const;

export const switchedVenue = { establishmentId: 'est-usd', currency: 'USD' };
