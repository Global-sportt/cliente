import type { DiscountCode, Promotion } from '../../../src/api/discounts';

export const owner = {
  venues: [
    { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
    { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['owner'] },
  ],
  courts: [
    { id: 'c1', establishmentId: 'e1', name: 'Cancha 1', status: 'active', image: '', sport: 'futbol' },
    { id: 'c2', establishmentId: 'e2', name: 'Cancha 2', status: 'active', image: '', sport: 'tenis' },
  ],
  courtsStatus: 'ready',
  pendingEstablishments: false,
  establishmentsError: false,
  canManage: true,
  owner: true,
  staff: false,
  venue: null,
  courtCount: 2,
  establishmentsStatus: null,
};

export function detail(id: string, currency = 'COP') {
  return {
    id,
    name: id,
    slug: id,
    timezone: 'America/Bogota',
    currency,
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function promotion(patch: Partial<Promotion> = {}): Promotion {
  return {
    id: 'p',
    establishmentId: 'e1',
    name: 'Noche de fútbol',
    description: null,
    active: true,
    startsAt: null,
    endsAt: null,
    space: null,
    discountCode: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

export function discountCode(patch: Partial<DiscountCode> = {}): DiscountCode {
  return {
    id: 'dc',
    establishmentId: 'e1',
    code: 'VERANO10',
    percentage: 10,
    validFrom: '2026-12-01T05:00:00.000Z',
    validUntil: '2026-12-31T04:59:59.999Z',
    active: true,
    usedAt: null,
    usedByBookingId: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...patch,
  };
}

export const mockId = 'b';

export const mockPublicCode = 'GS-001';

export const mockEstablishmentId = 'e1';

export const mockSpaceId = 'c1';

export const mockPlayerId = 'p1';

export const mockCreatedByUserId = 'u1';

export const makeBooking = () => ({ id: 'a' });

export const makeCancelledBooking = () => ({ id: 'b', totalMinor: '50000', status: 'cancelled' as const });

export const mockId2 = 'prev';

export const makeBooking2 = () => ({ id: 'c', establishmentId: 'e2', spaceId: 'c2', totalMinor: '250000' });

export const makeTenantForbiddenError = () => ({
  status: 403,
  code: 'TENANT_FORBIDDEN' as const,
  message: 'Sin acceso a la sede',
});

export const makeBooking3 = () => ({ id: 'a', totalMinor: '100000' });

export const makeBooking4 = () => ({
  id: 'b',
  establishmentId: 'e2',
  spaceId: 'c2',
  totalMinor: '5000',
  currency: 'USD' as const,
});

export const makeCases = () => ([
    promotion({ id: 'vigente', createdAt: '2026-12-02T10:00:00.000Z' }),
    promotion({ id: 'apagada', active: false }),
    promotion({ id: 'vencida', endsAt: '2020-01-01T00:00:00.000Z' }),
  ]);

export const makeCases2 = () => ([promotion({ id: 'otra-sede', establishmentId: 'e2' })]);

export const makeCases3 = () => ([promotion({ id: 'vigente' })]);

export const makeUseOwnerCourtsResponse = () => ({
  ...owner,
  venues: [],
  courts: [],
  courtsStatus: 'ready',
});

export const sampleData = {
  americaBogota: 'America/Bogota',
  status: 'confirmed',
  paymentMethod: 'card',
  totalMinor: '100000',
  currency: 'COP',
  totalMinor2: '200000',
} as const;
