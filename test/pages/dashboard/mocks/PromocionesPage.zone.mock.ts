import type { Promotion } from '../../../../src/api/discounts';

export const promotion: Promotion = {
  id: 'promo-1',
  establishmentId: 'est-1',
  name: 'Noche de fútbol',
  description: 'Partidos después de las 8',
  active: true,
  // Cierre del 20 de diciembre de Bogotá: en Auckland ya es el día 20 a las
  // 17:59, en Bogotá todavía el 19 a las 23:59.
  startsAt: '2026-12-01T05:00:00.000Z',
  endsAt: '2026-12-20T04:59:59.999Z',
  space: null,
  discountCode: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

export const makeNotFoundError = () => ({ status: 404, data: { code: 'NOT_FOUND' as const, message: 'Sede no encontrada.' } });

export const mockEstablishmentId = 'est-1';

export const makeForbiddenError = () => ({ status: 403, data: { code: 'FORBIDDEN' as const, message: 'Sin acceso al listado.' } });

export const makeHttp200Response = () => ({ status: 200, data: [promotion] });

export const makeHttp200Response2 = () => ({ status: 200, data: [] });

export const makeNotFoundError2 = () => ({ status: 404, data: { code: 'NOT_FOUND' as const } });

export const mockDate = '2026-12-18T00:00:00.000Z';

export const makeInput = () => ({
  target: { value: 'Noche de fútbol 2' },
});

export const makeInput2 = () => ({
  target: { value: 'Promo escrita a mano' },
});

export const sampleData = {
  name: 'Sede Norte',
} as const;
