import type { DiscountCode, Promotion } from '../../../src/api/discounts';
import { type PromotionDraft } from '../../../src/dashboard/promotions';

export const timeZone = 'America/Bogota';

export const today = '2026-12-05';

export const promotion: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos nocturnos',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-21T04:59:59.999Z',
  space: { id: 'space-1', name: 'Cancha Norte', slug: 'norte' },
  discountCode: {
    id: 'code-1',
    code: 'VERANO10',
    percentage: 10,
    active: true,
    usedAt: null,
  },
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

export const code: DiscountCode = {
  id: 'code-1',
  establishmentId: 'est-1',
  code: 'VERANO10',
  percentage: 10,
  validFrom: '2026-12-01T05:00:00.000Z',
  validUntil: '2027-01-31T04:59:59.999Z',
  active: true,
  usedAt: null,
  usedByBookingId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

export const draft = (patch: Partial<PromotionDraft> = {}): PromotionDraft => ({
  name: 'Martes de pádel',
  description: 'Doble turno',
  spaceId: 'space-1',
  codeId: '',
  startsAt: '2026-12-05',
  endsAt: '2026-12-20',
  ...patch,
});

export const mockEndsAt = '2026-12-31';

export const makeDraft = () => ({ name: '  ' });

export const makeLongInput = () => ('x'.repeat(81));

export const makeLongInput2 = () => ('x'.repeat(301));

export const makeDraft2 = () => ({ startsAt: '2026-12-20', endsAt: '2026-12-10' });

export const makeDraft3 = () => ({ startsAt: '', endsAt: '' });

export const makeDraft4 = () => ({ startsAt: '2026-11-01', endsAt: '2026-12-01' });

export const makePrevious = () => ({
  ...draft(),
  startsAt: '2026-11-01',
  endsAt: '2026-11-20',
});

export const mockEndsAt2 = '2026-12-01';

export const makePrevious2 = () => ({ ...draft(), startsAt: '2026-12-01', endsAt: '' });

export const makePromotionState = () => ({ ...promotion, active: false });

export const makePromotionState2 = () => ({ ...promotion, startsAt: '2027-01-10T05:00:00.000Z' });

export const makePromotionState3 = () => ({ ...promotion, endsAt: '2026-11-30T04:59:59.999Z' });

export const makeOtherCode = () => ({ ...code, id: 'code-2', code: 'OTRO20' as const });

export const makeUsedCode = () => ({
  ...code,
  id: 'code-3',
  code: 'USADO5' as const,
  usedAt: '2026-12-02T15:00:00.000Z',
});

export const makeInactiveCode = () => ({ ...code, id: 'code-4', active: false });

export const mockAssignableCodes = 'promo-1';

export const mockFormatDayKey = '2026-12-05';

export const mockDate = '2026-12-10T12:00:00.000Z';

export const mockCode = 'VERANO10';

export const mockValidFrom = '2026-12-06';

export const mockValidUntil = '2027-01-15';

export const mockIsValidDiscountCodeFormat = 'V-10_A';

export const makeCodeDraft = () => ({ percentage: '0' });

export const makeCodeDraft2 = () => ({ percentage: '10.5' });

export const makeCodeDraft3 = () => ({ percentage: '101' });

export const makeAError = () => ({ code: 'A' as const });

export const makeCodeDraft4 = () => ({ code: 'verano10' as const });

export const makeValidateDiscountCodeDraft = () => ([
  { id: 'code-9', code: 'VERANO10' as const },
]);

export const makeCodeDraft5 = () => ({ validFrom: '' });

export const makeCodeDraft6 = () => ({ validFrom: '2026-12-01' });

export const makeCodeDraft7 = () => ({ validFrom: '2026-12-20', validUntil: '2026-12-10' });

export const makeDiscountCodeState = () => ({ ...code, active: false });

export const makeDiscountCodeState2 = () => ({ ...code, validFrom: '2027-02-01T05:00:00.000Z' });

export const makeDiscountCodeState3 = () => ({ ...code, validUntil: '2026-12-01T05:00:00.000Z' });

export const makeDiscountCodeState4 = () => ({ ...code, usedAt: '2026-12-09T15:00:00.000Z' });

export const sampleData = {
  codeId: '',
  name: 'Nuevo nombre',
  name2: 'Sin fin',
  scheduled: 'scheduled',
  expired: 'expired',
  vERANO10Id: 'VERANO10',
  verano: '_VERANO',
  ab: 'AB',
  vERANO10: 'VERANO 10',
  used: 'used',
} as const;
