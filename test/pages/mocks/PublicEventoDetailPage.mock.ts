import type { PublicEvent } from '../../../src/api/publicEvents';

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

export const mockEvId = 'ev-1';

export const makePublicEventResponse = () => ({ ...copa, registrationOpen: false });

export const makePublicEventResponse2 = () => ({ ...copa, remainingSlots: null });

export const makeNotFoundError = () => ({
  status: 404,
  code: 'NOT_FOUND' as const,
  message: 'No existe',
  trace_id: 't1',
});

export const makeValidationErrorError = () => ({
  status: 400,
  code: 'VALIDATION_ERROR' as const,
  message: 'id must be a UUID',
  trace_id: 't3',
});

export const makeServerError = () => ({
  status: 500,
  code: 'SERVER' as const,
  message: 'Falló',
  trace_id: 't2',
});

export const sampleData = {
  evInexistente: 'ev-inexistente',
  noEsUuid: 'no-es-uuid',
} as const;
