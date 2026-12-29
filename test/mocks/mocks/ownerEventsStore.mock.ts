export const VENUE = 'est-1';

export const TODAY = '2026-12-05';

export const draft = (title: string) => ({
  establishmentId: VENUE,
  spaceId: null,
  title,
  date: TODAY,
  startsAt: '09:00',
  endsAt: '10:00',
  notes: '',
  kind: 'event' as const,
});

export const makeEventInput = () => ({
  establishmentId: VENUE,
  spaceId: null,
  title: '  Clínica de arqueros  ',
  date: TODAY,
  startsAt: '09:00',
  endsAt: '11:00',
  notes: '  Traer guantes.  ',
  kind: 'event' as const,
});

export const makeEventInput2 = () => ({
  establishmentId: VENUE,
  spaceId: null,
  title: 'Tarde',
  date: TODAY,
  startsAt: '18:00',
  endsAt: '19:00',
  notes: '',
  kind: 'event' as const,
});

export const makeEventInput3 = () => ({
  establishmentId: VENUE,
  spaceId: null,
  title: 'Mañana',
  date: TODAY,
  startsAt: '08:00',
  endsAt: '09:00',
  notes: '',
  kind: 'block' as const,
});

export const mockLegacyId = 'legacy-1';

export const mockTitle = 'Evento v1';

export const mockStartsAt = '09:00';

export const mockEndsAt = '10:00';

export const mockCreatedAt = '2026-12-01T00:00:00.000Z';

export const mockSetItem = 'globalsport.owner-events.v1';

export const makeEventsAndSeeded = () => ({
  events: [
    {
      id: 'legacy-1',
      establishmentId: VENUE,
      spaceId: null,
      title: 'Evento v1',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  seeded: [],
});

export const makeEventsAndSeeded2 = () => ({
  events: [
    {
      id: 'legacy-A',
      establishmentId: VENUE,
      spaceId: null,
      title: 'Evento pendiente de copia',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  seeded: [],
});

export const makeEventsAndSeeded3 = () => ({
  events: [
    {
      id: 'legacy-nuevo',
      establishmentId: VENUE,
      spaceId: null,
      title: 'Evento de una pestaña v1',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  seeded: [],
});

export const makeEventsAndSeeded4 = () => ({
  events: [
    {
      id: 'legacy-tardia',
      establishmentId: VENUE,
      spaceId: null,
      title: 'Evento tardío',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  seeded: [],
});

export const mockEndsAt2 = '23:00';

export const makeEventsAndSeeded5 = () => ({
  events: [
    {
      id: 'legacy-A',
      establishmentId: VENUE,
      spaceId: null,
      title: 'A',
      date: TODAY,
      startsAt: '09:00',
      endsAt: '10:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'legacy-B',
      establishmentId: VENUE,
      spaceId: null,
      title: 'B',
      date: TODAY,
      startsAt: '11:00',
      endsAt: '12:00',
      notes: '',
      kind: 'event' as const,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
    },
  ],
  seeded: [],
});

export const makeStorageEvent = () => ({ key: null });

export const mockSpaceId = 'court-1';

export const mockTitle2 = 'Torneo';

export const mockStartsAt2 = '18:00';

export const mockEndsAt3 = '20:00';

export const makeValidateEventDraft = () => ({ ...makeEventDraft(), title: 'ab' });

export const makeValidateEventDraft2 = () => ({ ...makeEventDraft(), date: '2026-02-31' });

export const makeValidateEventDraft3 = () => ({ ...makeEventDraft(), endsAt: '17:00' });

export const makeLongInput = () => ('x'.repeat(161));

export const mockId = 'e1';

export const makeFindEventConflict = () => ({ ...makeEventDraft(), startsAt: '19:00', endsAt: '21:00' });

export const makeFindEventConflict2 = () => ({ ...makeEventDraft(), spaceId: 'court-2', startsAt: '19:00', endsAt: '21:00' });

export const makeFindEventConflict3 = () => ({
  ...makeEventDraft(),
  startsAt: '19:00',
  endsAt: '21:00',
});

export const mockShiftDateKey = '2026-12-31';

export const mockShiftDateKey2 = '2026-03-01';

export const makeEventDraft = () => ({
  spaceId: mockSpaceId,
  title: mockTitle2,
  date: TODAY,
  startsAt: mockStartsAt2,
  endsAt: mockEndsAt3,
  notes: '',
  kind: 'event' as const,
});

export const sampleData = {
  otraSede: 'otra-sede',
  desdeLaPestanaA: 'Desde la pestaña A',
  desdeLaPestanaB: 'Desde la pestaña B',
  response: 1_800_000_000_000,
  withTimeOriginValue: 1_000,
  withTimeOriginValue2: 2_000,
  eventoExterno: 'Evento externo',
  sinCupoA: 'Sin cupo A',
  sinCupoB: 'Sin cupo B',
  sinCupoC: 'Sin cupo C',
  despuesDeLaBaja: 'Después de la baja',
  despuesDelBloqueo: 'Después del bloqueo',
  altaPendiente: 'Alta pendiente',
  otraAlta: 'Otra alta',
  despuesDeLaBajaPendiente: 'Después de la baja pendiente',
  inexistente: 'inexistente',
  otraInexistente: 'otra-inexistente',
  legacyA: 'legacy-A',
  kind: 'event',
  a: 'A',
  legacyB: 'legacy-B',
  b: 'B',
  propioDeLaV2: 'Propio de la v2',
  time: '09:00',
  time2: '10:00',
  legacyC: 'legacy-C',
  time3: '11:00',
  yOtra: 'y-otra',
  shiftDateKeyValue: 1,
} as const;
