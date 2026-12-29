export const PLAYER_ID = '9f8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

export const PUBLIC_BASE = 'https://media.avatar.test';

export const BIRTH_DATE = '1995-04-23';

export const OLD_AVATAR = `${PUBLIC_BASE}/users/${PLAYER_ID}/avatar/00000000-0000-4000-8000-000000000000.png`;

export const makeServer = () => ({ avatarUrl: null, birthDate: null });

export const mockEmail = 'ana@mock.test';

export const mockDisplayName = 'Ana Pérez';

export const mockFirstName = 'Ana';

export const mockLastName = 'Pérez';

export const mockNationalId = '1012345678';

export const mockCreatedAt = '2026-01-15T00:00:00.000Z';

export const mockAccessToken = 'access-token';

export const mockAccessTokenExpiresAt = '2026-12-13T12:15:00.000Z';

export const makeUploadsNotConfiguredError = () => ({
  status: 503,
  data: {
    status: 503,
    code: 'UPLOADS_NOT_CONFIGURED' as const,
    message: 'La carga de imágenes no está configurada.',
  },
});

export const makeValidationErrorError = () => ({
  status: 400,
  data: {
    status: 400,
    code: 'VALIDATION_ERROR' as const,
    message: 'avatarUrl debe ser una foto subida por este usuario.',
  },
});

export const makeCases = () => (['/']);

export const makeFile = () => (['x']);

export const makeTuFechaDeNacimientoInput = () => ({
  target: { value: '1990-01-01' },
});

export const mockAgeLabel = '1990-01-01';

export const sampleData = {
  status: 'active',
} as const;
