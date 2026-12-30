import type { SpaceSummary } from '../../../../src/api/establishments';

export function spaceFixture(overrides: Partial<SpaceSummary> = {}): SpaceSummary {
  return {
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
    ...overrides,
  };
}

export const mockEstablishmentId = 'est-1';

export const mockId = 'space-new';

export const mockUploadSpaceImageResponse = 'https://cdn.example.com/nueva.png';

export const makeLongInput = () => 'x'.repeat(81);

export const makeLongInput2 = () => 'y'.repeat(41);

export const makeNombreDeLaCanchaInput = () => ({
  target: { value: 'Cancha Sur' },
});

export const makeDeporteInput = () => ({ target: { value: 'futbol5' } });

export const makeDuracionDeLaFranjaInput = () => ({
  target: { value: '10' },
});

export const makeBufferEntreFranjasInput = () => ({
  target: { value: '130' },
});

export const makeTarifaBasePorHoraInput = () => ({
  target: { value: '45000' },
});

export const makeTarifaBasePorHoraInput2 = () => ({
  target: { value: '10.123' },
});

export const makeFotoDeLaCanchaInput = () => ({
  target: { value: 'foto.jpg' },
});

export const makeSpaceFixture = () => ({ presentationImageUrl: 'https://cdn.example.com/vieja.png' });

export const makeFotoDeLaCanchaInput2 = () => ({
  target: { value: '' },
});

export const makeSpaceFixture2 = () => ({ basePriceMinor: null, presentationImageUrl: null });

export const makeUint8Array = () => [1, 2, 3];

export const makeFile = () => ({
  type: 'image/png' as const,
});

export const makeValidationErrorError = () => ({
  status: 422,
  code: 'VALIDATION_ERROR' as const,
  message: 'Revisa los datos de la cancha.',
  details: [
    { field: 'name' },
    null,
    { field: 'slug' },
    { field: 'presentationImageUrl' },
  ],
});

export const makeSpaceFixture3 = () => ({
  operatingHours: [
    { dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 720 },
    { dayOfWeek: 1, opensAtMinutes: 840, closesAtMinutes: 1200 },
    { dayOfWeek: 2, opensAtMinutes: 480, closesAtMinutes: 1320 },
  ],
});

export const makeNombreDeLaCanchaInput2 = () => ({
  target: { value: 'Cancha Norte 2' },
});

export const makeAperturaMartesInput = () => ({
  target: { value: '09:00' },
});

export const makeNombreDeLaCanchaInput3 = () => ({
  target: { value: 'Cancha Sur corregida' },
});

export const mockTree = 'est-2';

export const exactTariffs = [
  { currency: 'KWD', minor: '9007199254740991', text: '9007199254740.991' },
  { currency: 'CLF', minor: '9007199254740991', text: '900719925474.0991' },
];
