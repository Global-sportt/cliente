import type { SpaceAvailability, SpaceSummary } from '../../../src/api/establishments';

export const space1: SpaceSummary = {
  id: 'space-1',
  name: 'Cancha Norte',
  slug: 'norte',
  sport: 'futbol5',
  slotMinutes: 60,
  bufferMinutes: 10,
  basePriceMinor: '4500000',
  status: 'active',
  presentationImageUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [],
};

const space2: SpaceSummary = {
  ...space1,
  id: 'space-2',
  name: 'Cancha Sur',
  slug: 'sur',
  status: 'maintenance',
  basePriceMinor: null,
};

export const availability: SpaceAvailability = {
  date: '2026-12-05',
  timezone: 'America/Bogota',
  currency: 'COP',
  spaceId: 'space-1',
  slots: [
    {
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T16:00:00.000Z',
      priceMinor: '4500000',
      currency: 'COP',
      available: true,
    },
    {
      startsAt: '2026-12-05T16:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
      priceMinor: '0',
      currency: 'COP',
      available: false,
    },
  ],
};

export const makeCases = () => (['/panel/est-1/espacios']);

export const makeActiveFetchMyEstablishmentsResponse = () => ([
  { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'active' as const, groups: ['owner'] },
]);

export const makeActiveFetchEstablishmentResponse = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  slug: 'norte',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
  status: 'active' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
});

export const makeSpacesResponse = () => ([space1, space2]);

export const mockId = 'space-new';

export const makeNombreDeLaCanchaInput = () => ({
  target: { value: 'Cancha Nueva' },
});

export const makeDeporteInput = () => ({
  target: { value: 'Fútbol 7' },
});

export const makeTarifaBasePorHoraInput = () => ({
  target: { value: '45000' },
});

export const makeNombreDeLaCanchaInput2 = () => ({
  target: { value: 'Cancha Norte 1' },
});

export const makeValidationError = () => ({
  status: 400,
  code: 'VALIDATION' as const,
  message: 'Revisa los datos',
  details: [{ field: 'name' }],
});

export const makeDeporteInput2 = () => ({ target: { value: 'Tenis' } });

export const makeFechaInput = () => ({
  target: { value: '2026-12-10' },
});

export const makeCanchaInput = () => ({
  target: { value: 'space-2' },
});

export const makeActiveFetchMyEstablishmentsResponse2 = () => ([
  { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'active' as const, groups: ['staff'] },
]);

export const makeInvitedFetchMyEstablishmentsResponse = () => ([
  { id: 'est-1', name: 'Sede Norte', slug: 'norte', status: 'invited' as const, groups: ['owner'] },
]);

export const makeInternalError = () => ({
  status: 500,
  code: 'INTERNAL' as const,
  message: 'No pudimos cargar las canchas',
});

export const makeSuspendedFetchEstablishmentResponse = () => ({
  id: 'est-1',
  name: 'Sede Norte',
  slug: 'norte',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
  status: 'suspended' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
});

export const makeTarifaBasePorHoraInput2 = () => ({
  target: { value: '50000' },
});

export const mockAccessToken = 'tok';

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'ana@test.com';

export const mockPassword = 'secreta';

export const mockEmail2 = 'beto@test.com';

export const makeName = () => ({ ...space1, name: 'Cancha Norte 1' });

export const makeHttp200Response = () => ({ status: 200, data: { ...space1, name: 'Cancha Norte 1' } });
