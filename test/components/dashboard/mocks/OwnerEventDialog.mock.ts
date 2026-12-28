import type { OwnerEvent } from '../../../../src/mocks/ownerEvents';

export const EXISTING: OwnerEvent = {
  id: 'event-1',
  establishmentId: 'est-1',
  spaceId: null,
  title: 'Torneo existente',
  date: '2026-12-05',
  startsAt: '09:00',
  endsAt: '11:00',
  notes: '',
  kind: 'event',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

export const mockEstablishmentId = "est-1";

export const makeCases = () => ([{ id: 'court-1', name: 'Cancha 1' }]);

export const mockDefaultDate = "2026-12-05";

export const mockFill = 'Torneo interno';

export const mockFill2 = '09:00';

export const mockFill3 = '11:00';

export const mockFill4 = 'Otro torneo';

export const mockFill5 = '10:00';

export const mockFill6 = '12:00';

export const makeTituloInput = () => ({
  target: { value: 'Clínica de saque' },
});

export const makeInicioInput = () => ({
  target: { value: '08:15' },
});

export const makeFinInput = () => ({
  target: { value: '09:45' },
});

export const makeTituloInput2 = () => ({
  target: { value: 'Bloqueo inválido' },
});

export const makeInicioInput2 = () => ({
  target: { value: '10:00' },
});

export const makeFinInput2 = () => ({
  target: { value: '09:00' },
});

export const mockFill7 = 'Después del torneo';

export const mockFill8 = 'ab';
