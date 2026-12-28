export const makeHttp200Response = () => ({
  status: 200,
  data: [],
});

export const mockEstablishmentId = 'est-9';

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'Sin permiso' },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const sampleData = {
  fetchEstablishmentCustomersValue: 50,
} as const;
