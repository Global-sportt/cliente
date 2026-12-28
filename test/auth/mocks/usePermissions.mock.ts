export const apiSnapshot = {
  version: 'api-1',
  establishmentId: 'est-1',
  role: 'staff' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: {
    'booking:read': 'establishment' as const,
    'booking:cancel': 'own' as const,
  },
};

export const mockUsePermissions = 'est-1';

export const makeRequirePermission = () => ({ scope: 'own' as const });

export const makeRequirePermission2 = () => ({ scope: 'any' as const });

export const makeForbiddenError = () => ({ status: 403, code: 'FORBIDDEN' as const, message: 'sin permisos' });
