import { type EstablishmentDetail } from '../../../../src/api/establishments';

function venue(overrides: Record<string, unknown> = {}) {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    active: true,
    href: '/panel/est-1/espacios',
    city: 'Cali',
    courts: 1,
    reservations: 2,
    pending: false,
    failed: false,
    ...overrides,
  };
}

export function detail(overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    address: 'Calle 1',
    city: 'Cali',
    contactPhone: '3001234567',
    transferKey: 'llave-secreta',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export const makeUseOwnerDashboardResponse = () => ({
  pending: false,
  hasVenues: true,
  venues: [
    venue(),
    venue({ id: 'est-2', name: 'Cancha Sur', href: '/panel/est-2/espacios' }),
  ],
});

export const mockRenderAt = '/panel/establecimientos?editar=est-1';

export const makeInput = () => ({ target: { value: 'Calle 2' } });

export const makeDetail = () => ({ id: 'est-2', name: 'Cancha Sur', address: 'Carrera 5' });

export const mockRenderAt2 = '/panel/establecimientos?editar=est-2';

export const mockRenderAt3 = '/panel/establecimientos?editar=ajena';

export const mockRenderAt4 = '/panel/establecimientos';

export const makeDetail2 = () => ({ city: 'Bogotá' });

export const mockDetail = 'est-1';

export const makeLlaveDeTransferenciaInput = () => ({
  target: { value: 'llave-nueva' },
});
