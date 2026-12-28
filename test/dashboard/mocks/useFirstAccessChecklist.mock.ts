const DETAIL = {
  id: 'est-1',
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  address: 'Calle 1',
  city: 'Cali',
  contactPhone: '3001234567',
  transferKey: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

export const SPACE = {
  id: 'court-1',
  name: 'Cancha 1',
  slug: 'cancha-1',
  sport: 'futbol',
  slotMinutes: 60,
  bufferMinutes: 0,
  basePriceMinor: '90000',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
};

export const makeHttp200DETAIL = () => ({ status: 200, data: DETAIL });

export const makeHttp404Status = () => ({ status: 404, data: { status: 404, message: 'No encontrado' } });

export const mockUseFirstAccessChecklist = 'est-1';
