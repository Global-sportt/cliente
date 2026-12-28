import type { EstablishmentDetail, SpaceSummary } from '../../../src/api/establishments';

export function establishment(overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function space(overrides: Partial<SpaceSummary> = {}): SpaceSummary {
  return {
    id: 'space-1',
    name: 'Cancha 1',
    slug: 'cancha-1',
    sport: 'Fútbol 5',
    presentationImageUrl: null,
    slotMinutes: 60,
    bufferMinutes: 0,
    basePriceMinor: '8000000',
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
    ...overrides,
  };
}

export const mockEstablishmentId = 'est-1';

export const makeEstablishment = () => ({ address: 'Calle 1', city: 'Cali' });

export const makeEstablishment2 = () => ({
  address: 'Calle 1',
  city: 'Cali',
  contactPhone: '3001234567',
});

export const makeInactiveBuildFirstAccessChecklist = () => ({
  establishmentId: 'est-1',
  establishment: establishment(),
  spaces: [space({ status: 'inactive' as const })],
});

export const makeSpace = () => ({
  operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 600, closesAtMinutes: 600 }],
});

export const makeSpace2 = () => ({ basePriceMinor: '0' });

export const makeSpace3 = () => ({ basePriceMinor: null });

export const makeFirstAccessChecklistInput = () => ({
  establishmentId: 'est-1',
  establishment: establishment(),
  spaces: [space()],
});

export const makeFirstAccessChecklistInput2 = () => ({
  establishmentId: 'est-1',
  establishment: establishment({ transferKey: 'llave-123' }),
  spaces: [space()],
  transfersEnabled: false,
});

export const makeFirstAccessChecklistInput3 = () => ({
  establishmentId: 'est-1',
  establishment: establishment({ transferKey: 'llave-123' }),
  spaces: [space()],
});

export const mockIsFirstAccessDismissed = 'est-2';
