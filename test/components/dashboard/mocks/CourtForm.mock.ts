import type { SpaceSummary } from '../../../../src/api/establishments';

export const space: SpaceSummary = {
  id: 'space-1',
  name: 'Cancha Norte',
  slug: 'norte',
  sport: 'futbol5',
  presentationImageUrl: null,
  slotMinutes: 60,
  bufferMinutes: 0,
  basePriceMinor: '4500000',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
};

export const ticket = {
  uploadUrl: 'https://r2.example.com/signed',
  method: 'PUT' as const,
  headers: { 'Content-Type': 'image/png' },
  key: 'establishments/est-1/spaces/space-1/x.png',
  publicUrl: 'https://cdn.example.com/establishments/est-1/x.png',
  expiresAt: '2026-12-05T12:15:00.000Z',
  maxBytes: 20971520,
};

export const mockSpaces = 'est-1';

export const mockId = 'space-new';

export const makeNombreDeLaCanchaInput = () => ({
  target: { value: 'Cancha Sur' },
});

export const makeDeporteInput = () => ({
  target: { value: 'futbol5' },
});

export const makeAperturaLunesInput = () => ({
  target: { value: '09:00' },
});

export const makeCierreLunesInput = () => ({
  target: { value: '18:00' },
});

export const makeUint8Array = () => ([1, 2, 3]);

export const makeFile = () => ({
  type: 'image/png' as const,
});

export const makeHttp200User = () => ({
  status: 200,
  data: { user: { id: 'user-1' }, accessToken: 'tok-1' },
});

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'ana@test.com';

export const mockPassword = 'secreta';

export const makeId = () => ({ ...space, id: 'space-new' });

export const makeFile2 = () => (['hola']);

export const makeFile3 = () => ({ type: 'text/plain' as const });

export const makeFormInput = () => ({ probe: true });

export const mockEmail2 = 'beto@test.com';

export const makeHttp201Response = () => ({ status: 201, data: { ...space, id: 'space-new' } });

export const mockRerender = 'est-2';

export const makeNombreDeLaCanchaInput2 = () => ({
  target: { value: 'Cancha Norte 2' },
});

export const makeName = () => ({ ...space, name: 'Cancha Norte 2' });

export const mockAvailability = 'space-1';

export const mockAvailability2 = '2026-12-05';

export const makeSetQueryData = () => ({
  date: '2026-12-05',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
  spaceId: 'space-1',
  slots: [],
});

export const makeNombreDeLaCanchaInput3 = () => ({
  target: { value: 'Cancha Norte 3' },
});

export const makeCases = () => (['2026-12-05', '2026-12-06']);

export const makeTarifaBasePorHoraInput = () => ({
  target: { value: '50000' },
});

export const mockId2 = 'space-b';

export const makeFormInput2 = () => ({ strict: true });

export const makeNombreDeLaCanchaInput4 = () => ({
  target: { value: 'Cancha Norte 1' },
});

export const sampleData = {
  timezone: 'America/Bogota',
  currency: 'COP',
} as const;
