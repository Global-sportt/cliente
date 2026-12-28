import type { CustomerProfile } from '../../../../src/api/credits';

export const TIME_ZONE = 'America/Bogota';

export const PROFILE: CustomerProfile = {
  id: 'c-1',
  displayName: 'Ana Pérez',
  email: 'ana@mock.test',
  phone: '3001234567',
  nationalId: '1012345678',
  birthDate: '1990-01-01',
  photoUrl: 'https://cdn.mock/ana.png',
};

export const mockFallbackNationalId = "999";

export const mockFallbackName = "Sin nombre";

export const makeCardInput = () => ({ profile: { ...PROFILE, birthDate: null } });

export const makeCardInput2 = () => ({ profile: { ...PROFILE, nationalId: null } });
