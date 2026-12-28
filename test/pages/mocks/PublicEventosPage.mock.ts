import type { PublicEvent, PublicEventList } from '../../../src/api/publicEvents';

export const copa: PublicEvent = {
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
};

export function list(items: PublicEvent[], total = items.length, totalPages = total === 0 ? 0 : 1): PublicEventList {
  return { items, page: 1, pageSize: 12, total, totalPages };
}

export const makeCollectPublicEventFiltersResponse = () => ({
  cities: ['Bogotá', 'Cali'],
  sports: ['Fútbol', 'Baloncesto'],
});

export const makeCiudadInput = () => ({ target: { value: 'Cali' } });

export const makeDeporteInput = () => ({
  target: { value: 'Baloncesto' },
});

export const makeMockResolvedValueOnceResponse = () => ({ ...list([{ ...copa, id: 'ev-2', name: 'Copa Dos' }], 2, 2), page: 2 });

export const sampleData = {
  eventosPublicosRoute: '/eventos-publicos?city=Bogot%C3%A1',
  zero: 0,
  eventosPublicosRoute2: '/eventos-publicos?sport=F%C3%BAtbol',
  listValue: 2,
} as const;
