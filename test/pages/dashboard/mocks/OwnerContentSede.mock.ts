import type { Promotion } from '../../../../src/api/discounts';

export const promotion: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos después de las 8',
  active: true,
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-20T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

export const mockEstablishmentId = 'est-1';

export const makeHttp200Response = () => ({ status: 200, data: [] });

export const makeHttp404Response = () => ({ status: 404, data: {} });

export const makeInput = () => ({
  target: { value: 'Borrador de la sede uno' },
});

export const mockEstablishmentId2 = 'est-2';

export const makeInput2 = () => ({ target: { value: 'SEDEUNO10' } });

export const makePorcentajeDeDescuentoInput = () => ({
  target: { value: '25' },
});

export const makeInput3 = () => ({ target: { value: 'Promo sin zona' } });

export const makeHttp200Response2 = () => ({ status: 200, data: [promotion] });

export const makeHttp201Response = () => ({ status: 201, data: { ...promotion, id: 'promo-2' } });

export const makeInput4 = () => ({
  target: { value: 'Promo con zona' },
});
