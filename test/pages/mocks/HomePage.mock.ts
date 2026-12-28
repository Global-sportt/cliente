export const makeCases = () => (['/']);

export const makeFile = () => (['x']);

export const makeActiveUser = () => ({
  id: 'u1',
  email: 'ana@mock.test',
  displayName: 'Ana Pérez',
  emailVerified: true,
  avatarUrl: null,
  birthDate: null,
  locale: 'es-CO',
  status: 'active' as const,
  createdAt: '2026-01-15T00:00:00.000Z',
});

export const makeLogoutAllResponse = () => ({ message: 'ok' });

export const mockReplaceAvatarResponse = 'https://cdn.mock/ana.png';

export const makeMyProfileResponse = () => ({
  userId: 'u1',
  displayName: 'Ana Pérez',
  birthDate: '1995-04-23',
  avatarUrl: null,
  phone: null,
});

export const mockBirthDate = '1990-01-01';

export const makeUploadsNotConfiguredError = () => ({
  status: 503,
  code: 'UPLOADS_NOT_CONFIGURED' as const,
  message: 'La carga de imágenes no está configurada.',
});

export const makeTuFechaDeNacimientoInput = () => ({
  target: { value: '1995-04-23' },
});

export const makeTuFechaDeNacimientoInput2 = () => ({
  target: { value: '2999-01-01' },
});

export const makeValidationErrorError = () => ({
  status: 400,
  code: 'VALIDATION_ERROR' as const,
  message: 'birthDate no es válida.',
  trace_id: 'trace-perfil-1',
  details: { reasons: ['La fecha debe tener formato YYYY-MM-DD.'] },
});

export const makeValidationErrorError2 = () => ({
  status: 400,
  code: 'VALIDATION_ERROR' as const,
  message: 'birthDate debe ser una fecha pasada.',
});

export const sampleData = {
  applicationPdf: 'application/pdf',
} as const;
