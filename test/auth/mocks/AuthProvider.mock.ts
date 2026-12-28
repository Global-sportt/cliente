export const mockAccessToken = 'token';

export const mockAccessTokenExpiresAt = '2026-12-11T00:00:00Z';

export const mockEmail = 'jugador@example.com';

export const makeCases = () => (['/cuenta?origen=correo']);

export const makeMockedResponse = () => ({ message: 'Contraseña actualizada' });

export const makeCases2 = () => (['/reset-password?token=reset-token']);

export const makeContrasenaNuevaInput = () => ({ target: { value: 'frase-segura-123' } });

export const mockAccessToken2 = 'token-de-prueba';

export const mockAccessTokenExpiresAt2 = '2026-12-10T07:00:00.000Z';

export const mockUserId = 'user-1';

export const mockEmail2 = 'ana@mock.test';

export const mockDisplayName = 'Ana';

export const makeSetQueryData = () => (['bookings', 'est-1']);

export const makeSetQueryData2 = () => (['fila cacheada']);

export const makeRememberPermissions = () => ({
  version: 'v1',
  establishmentId: 'est-1',
  role: 'owner' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: { 'report:read': 'establishment' as const },
});

export const mockReadPermissionsCache = 'est-1';

export const sampleData = {
  status: 'active',
} as const;
