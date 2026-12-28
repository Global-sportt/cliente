export const promotionNorte = {
  id: 'promo-norte',
  establishmentId: 'est-1',
  name: 'Promo Norte',
  description: '',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-31T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

export const promotionSur = { ...promotionNorte, id: 'promo-sur', establishmentId: 'est-2', name: 'Promo Sur' };

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const makeHttp200Items = () => ({ status: 200, data: { items: [], nextCursor: null, hasMore: false } });

export const makeNotFoundError = () => ({ status: 404, data: { code: 'NOT_FOUND' as const } });

export const mockSelectEstablishment = 'est-1';

export const makeInput = () => ({ target: { value: 'Enviada' } });

export const makeInput2 = () => ({ target: { value: 'Nueva edición' } });

export const makeForbiddenError = () => ({ status: 403, data: { code: 'FORBIDDEN' as const } });

export const makeInput3 = () => ({ target: { value: 'Promo nueva' } });

export const makeHttp201Response = () => ({
  status: 201,
  data: { ...promotionNorte, id: 'otra', name: 'Promo nueva' },
});

export const makeInput4 = () => ({ target: { value: 'Promo A' } });

export const mockSelectEstablishment2 = 'est-2';

export const makeInput5 = () => ({
  target: { value: 'Borrador de la Sur' },
});

export const makeHttp201Response2 = () => ({
  status: 201,
  data: { ...promotionNorte, id: 'promo-a', name: 'Promo A' },
});

export const makeInput6 = () => ({
  target: { value: 'VERANO10' },
});

export const makeInput7 = () => ({ target: { value: '32' } });

export const makeInput8 = () => ({ target: { value: 'VERANO10' } });

export const makeInput9 = () => ({ target: { value: 'SUR20' } });

export const makeInput10 = () => ({ target: { value: 'NORTE30' } });

export const makeHttp201Id = () => ({
  status: 201,
  data: {
    id: 'code-1', code: 'VERANO10' as const, percentage: 10, active: true,
    validFrom: '2026-12-13T05:00:00.000Z', validUntil: '2027-01-12T04:59:59.999Z',
  },
});

export const makeInput11 = () => ({
  target: { value: 'SUR20' },
});

export const makeHttp201Id2 = () => ({
  status: 201,
  data: {
    id: 'code-1',
    code: 'VERANO10' as const,
    percentage: 10,
    validFrom: '2026-12-13T05:00:00.000Z',
    validUntil: '2027-01-12T04:59:59.999Z',
    active: true,
  },
});

export const makeForbiddenError2 = () => ({
  status: 403,
  data: { code: 'FORBIDDEN' as const, message: 'Sin permiso en la sede Norte.' },
});

export const makeVenue = () => ({ limit: 3 });

export const makeInput12 = () => ({ target: { value: 'Cancha nueva' } });

export const makeInput13 = () => ({ target: { value: 'Ya está lista.' } });

export const makeInput14 = () => ({ target: { value: 'Próxima jornada' } });

export const makeHttp201Id3 = () => ({
  status: 201,
  data: {
    id: 'news-1', establishmentId: 'est-1', title: 'Cancha nueva',
    body: 'Ya está lista.', publishedAt: '2026-12-13T10:00:00.000Z', endsAt: null,
  },
});

export const makeInput15 = () => ({
  target: { value: 'Novedad de la Norte' },
});

export const makeInput16 = () => ({
  target: { value: 'Cancha nueva.' },
});

export const makeHttp201Id4 = () => ({
  status: 201,
  data: {
    id: 'news-1',
    establishmentId: 'est-1',
    title: 'Novedad de la Norte',
    body: 'Cancha nueva.',
    publishedAt: '2026-12-13T10:00:00.000Z',
    endsAt: null,
  },
});

export const makeVenue2 = () => ({ limit: 50 });

export const sampleData = {
  timezone: 'America/Bogota',
} as const;
