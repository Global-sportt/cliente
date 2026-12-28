import { type PromoCode, type PromoCodeDraft, type PromotionDraft } from '../../../src/mocks/ownerContent';

export const TODAY = '2026-12-05';

export function code(patch: Partial<PromoCode> = {}): PromoCode {
  return {
    id: 'c1',
    establishmentId: 'e1',
    code: 'DIELUZ20',
    discountType: 'percent' as const,
    discountValue: 20,
    expiresAt: '2026-12-31',
    maxRedemptions: 100,
    onePerUser: true,
    promotionId: null,
    clientId: null,
    clientName: null,
    clientEmail: null,
    status: 'active',
    redeemedBy: [],
    deliveredAt: null,
    createdAt: '2026-12-01T10:00:00.000Z',
    ...patch,
  };
}

export function codeDraft(patch: Partial<PromoCodeDraft> = {}): PromoCodeDraft {
  return {
    code: 'NUEVO20',
    discountType: 'percent' as const,
    discountValue: 20,
    expiresAt: '2026-12-31',
    maxRedemptions: 100,
    onePerUser: true,
    association: 'none' as const,
    promotionId: '',
    clientId: '',
    ...patch,
  };
}

export const promoDraft: PromotionDraft = {
  title: 'Descuento',
  category: 'Descuentos',
  description: '',
  imageUrl: null,
  startsAt: '2026-12-05',
  endsAt: '2026-12-12',
  codeId: '',
};

export const mockFormatDate = '2026-12-31';

export const mockContentState = '2026-12-04';

export const makeInactiveCode = () => ({ status: 'inactive' as const });

export const makeCode = () => ({ expiresAt: '2026-12-01' });

export const makeCode2 = () => ({ redeemedBy: ['a', 'b'], maxRedemptions: 2 });

export const makeDiscountLabel = () => ({ discountType: 'percent' as const, discountValue: 20 });

export const makeDiscountLabel2 = () => ({ discountType: 'fixed' as const, discountValue: 2000000 });

export const mockNormalizeCode = '  die luz 20 ';

export const makeValidatePromotionDraft = () => ({ ...promoDraft, endsAt: '2026-12-04' });

export const makeValidatePromotionDraft2 = () => ({ ...promoDraft, startsAt: '2026-11-01', endsAt: '2026-11-30' });

export const makeCodeDraft = () => ({ code: 'dieluz20' as const });

export const makeCodeDraft2 = () => ({ discountValue: 120 });

export const makeCodeDraft3 = () => ({ discountType: 'fixed' as const, discountValue: 50 });

export const makeCodeDraft4 = () => ({ expiresAt: '2026-12-01', maxRedemptions: 0 });

export const makeCodeDraft5 = () => ({ association: 'promotion' as const });

export const makeCodeDraft6 = () => ({ association: 'client' as const });

export const makeCode3 = () => ({ redeemedBy: ['u1'] });

export const makeCode4 = () => ({ clientId: 'c1' });

export const sampleData = {
  otraCosa: 'otra-cosa',
  active: 'active',
  inactive: 'inactive',
  expired: 'expired',
  all: 'all',
  exhausted: 'exhausted',
  generatePromoCodeValue: 8,
  generatePromoCodeValue2: 6,
  u1Id: 'u1',
  u3Id: 'u3',
  c1Id: 'c1',
} as const;
