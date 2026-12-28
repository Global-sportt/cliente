import type { DiscountCode, Promotion } from '../../../../src/api/discounts';

export const promotionBase: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos después de las 8',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-20T04:59:59.999Z',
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

export const promotionWithoutCode: Promotion = {
  ...promotionBase,
  id: 'promo-2',
  name: 'Martes sin código',
  discountCode: null,
  space: null,
  endsAt: '2026-12-13T04:59:59.999Z',
};

export const codeBase: DiscountCode = {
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

export const freeCode: DiscountCode = {
  ...codeBase,
  id: 'code-3',
  code: 'LIBRE20',
  percentage: 20,
};

export const usedCode: DiscountCode = {
  ...codeBase,
  id: 'code-2',
  code: 'USADO5',
  percentage: 5,
  usedAt: '2026-12-02T15:00:00.000Z',
  usedByBookingId: 'booking-9',
};

export const mockSlug = 'norte';

export const mockCode = 'VERANO10';

export const makeActiveStatus = () => ({
  status: 200,
  data: [
    {
      id: 'space-1',
      name: 'Cancha Norte',
      slug: 'norte',
      sport: 'futbol5' as const,
      presentationImageUrl: null,
      slotMinutes: 60,
      bufferMinutes: 0,
      basePriceMinor: '4500000',
      status: 'active' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      operatingHours: [],
    },
  ],
});

export const makeHttp200Null = () => ({ status: 200, data: null });

export const makeCases = () => (['post', 'patch']);

export const makeHttp200Items = () => ({ status: 200, data: { items: [], nextCursor: null, hasMore: false } });

export const mockEstablishmentId = 'est-1';

export const mockPublishedAt = '2026-12-12T10:00:00.000Z';

export const makePublished = () => ([
  {
    id: 'news-1',
    establishmentId: 'est-1',
    title: 'Torneo de fin de semana',
    body: 'Inscripciones abiertas en la sede.',
    publishedAt: '2026-12-10T10:00:00.000Z',
    endsAt: null,
  },
]);

export const makeTituloInput = () => ({
  target: { value: 'Noticia de prueba' },
});

export const makeContenidoInput = () => ({
  target: { value: 'Cuerpo de la noticia' },
});

export const makeInput = () => ({
  target: { value: 'Martes de pádel' },
});

export const makeInput2 = () => ({
  target: { value: '2026-12-05' },
});

export const makeInput3 = () => ({
  target: { value: '2026-12-20' },
});

export const makeInput4 = () => ({
  target: { value: 'code-3' },
});

export const makeInput5 = () => ({
  target: { value: 'Jueves sin código' },
});

export const makeInput6 = () => ({
  target: { value: '2026-12-21' },
});

export const makeInput7 = () => ({ target: { value: '' } });

export const makeInput8 = () => ({ target: { value: '2026-11-30' } });

export const makeInput9 = () => ({ target: { value: '2026-12-02' } });

export const makeInput10 = () => ({ target: { value: '2026-12-24' } });

export const makePromotionNameExistsError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'PROMOTION_NAME_EXISTS' as const,
    message: 'La promoción Noche de fútbol ya existe en esta sede.',
  },
});

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const makeInput11 = () => ({
  target: { value: 'Noche de fútbol' },
});

export const makeInput12 = () => ({
  target: { value: 'Noche de fútbol 2' },
});

export const makeInstallDiscounts = () => ({
  promotions: [
    {
      ...promotionBase,
      endsAt: '2026-11-20T04:59:59.999Z',
    },
  ],
  codes: [],
});

export const makeCodigoPromocionalInput = () => ({
  target: { value: 'OTONO15' },
});

export const makePorcentajeDeDescuentoInput = () => ({
  target: { value: '15' },
});

export const makeVigenteDesdeInput = () => ({
  target: { value: '2026-12-06' },
});

export const makeVigenteHastaInput = () => ({
  target: { value: '2027-01-15' },
});

export const makeCodigoPromocionalInput2 = () => ({
  target: { value: 'MALPORC' },
});

export const makePorcentajeDeDescuentoInput2 = () => ({
  target: { value: '150' },
});

export const makePorcentajeDeDescuentoInput3 = () => ({
  target: { value: '20' },
});

export const makeVigenteHastaInput2 = () => ({
  target: { value: '2026-12-10' },
});

export const makeDiscountCodeExistsError = () => ({
  status: 409,
  data: {
    status: 409,
    code: 'DISCOUNT_CODE_EXISTS' as const,
    message: 'El código VERANO10 ya existe en esta sede.',
  },
});

export const makeHttp200Response2 = () => ({ status: 200, data: [codeBase] });

export const makeCodigoPromocionalInput3 = () => ({
  target: { value: 'verano10' },
});

export const sampleData = {
  name: 'Cancha Norte',
} as const;
