import { type EstablishmentDetail } from '../../../../src/api/establishments';

export const detail = (overrides: Partial<EstablishmentDetail> = {}): EstablishmentDetail => ({
  id: 'est-1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  logoUrl: 'https://cdn.example.com/est-1/logo.png',
  bannerUrl: 'https://cdn.example.com/est-1/banner.png',
  primaryColor: '#082b55',
  secondaryColor: '#087cc1',
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

export const mockEstablishmentId = "est-1";

export const mockId = 'first-user';

export const mockAccessToken = 'tok';

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'first@example.test';

export const mockPassword = 'password';

export const makeFormInput = () => ({
  data: detail({ logoUrl: null, bannerUrl: null, primaryColor: null, secondaryColor: null }),
});

export const makeColorPrimarioInput = () => ({
  target: { value: 'azul' },
});

export const makeColorPrimarioInput2 = () => ({
  target: { value: '#123456' },
});

export const mockUploadEstablishmentImageResponse = 'https://cdn.example.com/est-1/profile/new.png';

export const makeUint8Array = () => ([1, 2, 3]);

export const makeFile = () => ({
  type: 'image/png' as const,
});

export const makeFile2 = () => (['hola']);

export const makeFile3 = () => ({ type: 'text/plain' as const });

export const makePermissionDeniedError = () => ({
  status: 403,
  code: 'PERMISSION_DENIED' as const,
  message: 'sin permiso',
});

export const makeColorSecundarioInput = () => ({
  target: { value: '#abcdef' },
});

export const makeFormInput2 = () => ({ canEdit: false });
