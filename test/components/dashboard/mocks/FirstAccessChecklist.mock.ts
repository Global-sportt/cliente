import { buildFirstAccessChecklist } from '../../../../src/dashboard/firstAccessChecklist';

export function steps(overrides: Parameters<typeof buildFirstAccessChecklist>[0]) {
  return buildFirstAccessChecklist(overrides);
}

export const makeActiveSteps = () => ({
  establishmentId: 'est-1',
  establishment: {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP' as const,
    status: 'active' as const,
    address: 'Calle 1',
    city: 'Cali',
    contactPhone: '3001234567',
    transferKey: 'llave-1',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  spaces: [
    {
      id: 'court-1',
      name: 'Cancha 1',
      slug: 'cancha-1',
      sport: 'futbol' as const,
      presentationImageUrl: null,
      slotMinutes: 60,
      bufferMinutes: 0,
      basePriceMinor: '90000',
      status: 'active' as const,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
    },
  ],
});

export const makeCardInput = () => ({ done: 2 });

export const makeCardInput2 = () => ({ dismissed: true });
