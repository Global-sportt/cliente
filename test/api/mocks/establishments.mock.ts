export const onboarding = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  address: 'Calle 10',
  city: 'Bogotá',
  contactEmail: 'first@example.test',
  contactPhone: '5550101',
  sport: 'futbol',
  transferKey: 'referencia',
};

export const makeXError = () => ({ status: 401, code: 'X' as const, message: 'm' });

export const makeTenantForbiddenError = () => ({
  status: 403,
  code: 'TENANT_FORBIDDEN' as const,
  message: 'm',
});

export const makePermissionDeniedError = () => ({
  status: 403,
  code: 'PERMISSION_DENIED' as const,
  message: 'm',
});

export const makeCapabilityDeniedError = () => ({
  status: 403,
  code: 'CAPABILITY_DENIED' as const,
  message: 'm',
});

export const makeXError2 = () => ({ status: 500, code: 'X' as const, message: 'm' });

export const makeShiftOverrideForbiddenError = () => ({
  status: 403,
  code: 'SHIFT_OVERRIDE_FORBIDDEN' as const,
  message: 'No puedes anular este cierre.',
});

export const makeHttp200Response = () => ({ status: 200, data: {} });

export const mockFetchEstablishment = 'e1';

export const mockFetchSpaceAvailability = 's1';

export const mockFetchSpaceAvailability2 = '2026-02-01';

export const makeActiveCreateSpace = () => ({
  name: 'Cancha',
  sport: 'futbol' as const,
  slotMinutes: 60,
  bufferMinutes: 0,
  status: 'active' as const,
});

export const makeSpaceInput = () => ({ name: 'Nueva' });

export const makeEstablishmentInput = () => ({
  logoUrl: 'https://cdn.example.com/establishments/e1/profile/logo.png',
  bannerUrl: null,
  primaryColor: '#082b55',
  secondaryColor: '#08c',
});

export const makeEstablishmentInput2 = () => ({ paymentReminderMessageTemplate: 'Hola {{codigo}}' });

export const makePermissionDeniedError2 = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'sin permiso' },
});

export const makeEstablishmentInput3 = () => ({ paymentReminderMessageTemplate: 'x' });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeCases = () => ([200, 401, 403]);

export const makeHttp204Response = () => ({ status: 204 });

export const makeHttp200Response2 = () => ({ status: 200, data: [] });

export const mockEmail = 'first@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'second@example.test';

export const makeCsrfTokenInvalidError = () => ({ code: 'CSRF_TOKEN_INVALID' as const });

export const makeHttp200CsrfToken = () => ({ status: 200, data: { csrfToken: 'csrf' } });

export const makeHttp401Response = () => ({ status: 401 });

export const makeEstablishmentInput4 = () => ({ primaryColor: '#082b55' });

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/e1', method: 'patch' as const });

export const makeRunLateSessionSwitch2 = () => ({ url: '/establishments/e1/transfer-key', method: 'put' as const });

export const makeXError3 = () => ({ status: 401, code: 'X' as const, message: 'raw' });

export const makeXError4 = () => ({ status: 404, code: 'X' as const, message: 'no existe' });

export const sampleData = {
  e1Id: 'e1',
  llaveNueva: 'llave-nueva',
} as const;
