export const makePermissions = () => ({ 'report:read': 'platform' });

export const makeUnauthenticatedError = () => ({
  status: 401,
  code: 'UNAUTHENTICATED' as const,
  message: 'Sesión vencida',
});

export const makeInternalError = () => ({
  status: 500,
  code: 'INTERNAL' as const,
  message: 'No pudimos validar tu acceso',
});

export const sampleData = {
  membershipStatus: 'active',
} as const;
