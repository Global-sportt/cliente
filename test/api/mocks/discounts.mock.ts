export const makeHttp200Response = () => ({ status: 200, data: [] });

export const mockEstablishmentId = 'est-1';

export const makePromotionInput = () => ({
  name: 'Noche de fútbol',
  discountCodeId: 'code-1',
  startsAt: '2026-12-05T05:00:00.000Z',
  endsAt: '2026-12-21T04:59:59.999Z',
});

export const mockPromoId = 'promo-1';

export const makePromotionInput2 = () => ({ discountCodeId: null });

export const makeDiscountCodeInput = () => ({
  code: 'VERANO10' as const,
  percentage: 10,
  validFrom: '2026-12-05T05:00:00.000Z',
  validUntil: '2027-01-31T04:59:59.999Z',
});

export const mockDeactivateDiscountCode = 'code-1';

export const makeValidationErrorError = () => ({
  status: 400,
  data: {
    status: 400,
    code: 'VALIDATION_ERROR' as const,
    message: 'La petición contiene datos inválidos.',
    details: [
      { field: 'name', constraints: ['too long'] },
      { field: 'discountCodeId', constraints: ['sameEstablishment'] },
    ],
  },
});

export const makeLongInput = () => ('x'.repeat(81));

export const makePromotionNameExistsError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'PROMOTION_NAME_EXISTS' as const,
    message: 'La promoción Noche de fútbol ya existe en esta sede.',
  },
});

export const makePromotionInput3 = () => ({ name: 'Noche de fútbol' });

export const makeDiscountCodeExistsError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'DISCOUNT_CODE_EXISTS' as const,
    message: 'El código VERANO10 ya existe en esta sede.',
  },
});

export const makePermissionDeniedError = () => ({
  status: 403,
  data: {
    status: 403,
    code: 'PERMISSION_DENIED' as const,
    message: 'Sin permiso price:manage.',
  },
});

export const makePromotionInput4 = () => ({ name: 'Noche' });

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeValidationErrorError2 = () => ({
  status: 400,
  code: 'VALIDATION_ERROR' as const,
  message: 'Datos inválidos',
  details: [
    null,
    { field: 42 },
    { field: 'desconocido', constraints: ['x'] },
    { field: 'description' },
  ],
});

export const makePromotion = () => ({
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: null,
  active: true,
  startsAt: '2026-12-05T05:00:00.000Z',
  endsAt: '2026-12-21T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
});

export const makeCode = () => ({
  id: 'code-1',
  establishmentId: 'est-1',
  code: 'VERANO10' as const,
  percentage: 10,
  validFrom: '2026-12-01T05:00:00.000Z',
  validUntil: '2027-01-31T04:59:59.999Z',
  active: true,
  usedAt: null,
  usedByBookingId: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
});

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'second@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'first@example.test';

export const makePromotionInput5 = () => ({
  name: 'Noche de fútbol',
  startsAt: '2026-12-05T05:00:00.000Z',
  endsAt: '2026-12-21T04:59:59.999Z',
});

export const makeDiscountCodeInput2 = () => ({
  code: 'VERANO10' as const,
  percentage: 10,
  validFrom: '2026-12-01T05:00:00.000Z',
  validUntil: '2027-01-31T04:59:59.999Z',
});
