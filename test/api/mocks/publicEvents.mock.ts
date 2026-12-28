import { PUBLIC_EVENTS_PAGE_SIZE } from '../../../src/api/publicEvents';

export function item(overrides: Record<string, unknown> = {}) {
  return {
    id: 'ev-1',
    name: 'Copa Abierta',
    sport: 'Fútbol',
    establishment: {
      id: 'est-1',
      name: 'Sede Norte',
      slug: 'sede-norte',
      city: 'Bogotá',
    },
    startsAt: '2027-01-10T12:00:00.000Z',
    endsAt: '2027-01-11T12:00:00.000Z',
    remainingSlots: 8,
    registrationOpen: true,
    ...overrides,
  };
}

export function pagePayload(items: unknown[] = [], total = items.length) {
  return {
    items,
    page: 1,
    pageSize: PUBLIC_EVENTS_PAGE_SIZE,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / PUBLIC_EVENTS_PAGE_SIZE),
  };
}

export const makePublicEventsQueryParamsInput = () => ({ city: '  ', sport: null, page: 0, pageSize: 0 });

export const makePublicEventsQueryParamsInput2 = () => ({
  city: '  Medellín ',
  sport: ' Baloncesto',
  page: 2.9,
  pageSize: 200,
});

export const makeItem = () => ({
  establishment: { id: 'est-2', name: 'Sede Sur', slug: 'sede-sur' },
  startsAt: 'sin-fecha',
  endsAt: undefined,
  remainingSlots: 'muchos',
  registrationOpen: 'sí',
});

export const makeItem2 = () => ({ remainingSlots: 0 });

export const makeItem3 = () => ({ id: ' ' });

export const makeItem4 = () => ({ name: '' });

export const makeItem5 = () => ({ sport: null });

export const makeItem6 = () => ({ establishment: null });

export const makeItem7 = () => ({ establishment: { id: 'est-1', name: 'Sede', slug: '' } });

export const makePagePayload = () => ([item(), item({ id: 'ev-2', name: 'Copa Dos' }), { id: 'roto' }]);

export const makeHttp200PagePayload = () => ({ status: 200, data: pagePayload([item()], 1) });

export const makePublicEventsInput = () => ({ city: 'Bogotá', sport: 'Fútbol', page: 2 });

export const makeHttp500Message = () => ({ status: 500, data: { message: 'caído' } });

export const makeHttp200Item = () => ({ status: 200, data: item() });

export const mockFetchPublicEvent = 'ev/1';

export const makeHttp200Id = () => ({ status: 200, data: { id: 'ev-1' } });

export const mockEvId = 'ev-1';

export const makeItem8 = () => ({
  id: 'ev-2',
  sport: 'Baloncesto' as const,
  establishment: { id: 'est-2', name: 'Sede Sur', slug: 'sede-sur', city: 'Cali' },
});

export const makeItem9 = () => ({
  id: 'ev-3',
  establishment: { id: 'est-3', name: 'Sede Centro', slug: 'centro', city: null },
});

export const makeItem10 = () => ({ id: 'ev-4', sport: 'Fútbol' });

export const sampleData = {
  pagePayloadValue: 2,
  page: 1,
  total: 4,
  total2: 999,
  totalPages: 99,
} as const;
