import { type EstablishmentDetail } from '../../../../src/api/establishments';

export function detail(overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail {
  return {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    address: 'Calle 1',
    city: 'Cali',
    contactPhone: '3001234567',
    transferKey: 'llave-secreta',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export const mockEstablishmentId = 'est-1';

export const mockId = 'first-user';

export const mockAccessToken = 'tok';

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'first@example.test';

export const mockPassword = 'password';

export const makeInput = () => ({ target: { value: 'Calle 99' } });

export const makeDetail = () => ({ city: 'Bogotá' });

export const makeInput2 = () => ({
  target: { value: 'Calle 99' },
});

export const makeInput3 = () => ({ target: { value: '   ' } });

export const makeInput4 = () => ({ target: { value: '' } });

export const makeFormInput = () => ({ canEditTransferKey: true });

export const makeInput5 = () => ({
  target: { value: 'llave-nueva' },
});

export const makeFormInput2 = () => ({ canEditProfile: false, canEditTransferKey: true });

export const makeInput6 = () => ({ target: { value: '12' } });

export const makeInternalError = () => ({
  status: 500,
  code: 'INTERNAL' as const,
  message: 'No pudimos rotar la llave.',
});

export const makeDetail2 = () => ({ address: 'Calle 99' });

export const makeSessionChangedError = () => ({
  status: 401,
  code: 'SESSION_CHANGED' as const,
  message: 'La sesión cambió durante la solicitud.',
});
