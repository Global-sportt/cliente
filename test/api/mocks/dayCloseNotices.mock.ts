export const notice = {
  id: 'close-1',
  date: '2026-12-12',
  establishmentId: 'est-1',
  title: 'Cierre del 2026-12-12',
  body: '12 reservas · 1 no-show · 0 canceladas · $ 450.000',
  url: '/establecimientos/est-1/cierres/2026-12-12',
  createdAt: '2026-12-13T04:05:00.000Z',
};

export const makeHttp200Items = () => ({ status: 200, data: { items: [] } });

export const makeHttp200Items2 = () => ({ status: 200, data: { items: [notice] } });

export const mockEstablishmentId = 'est-1';

export const mockFetchDayCloseNotices = 'sede con espacio';

export const makeHttp200Response = () => ({ status: 200, data: {} });

export const makePermissionDeniedError = () => ({
  status: 403,
  data: {
    status: 403,
    code: 'PERMISSION_DENIED' as const,
    message: 'Tu membresía no tiene permiso para esta acción.',
  },
});

export const makeNetworkError = () => ({ error: 'network' as const });

export const sampleData = {
  fetchDayCloseNoticesValue: 10,
} as const;
