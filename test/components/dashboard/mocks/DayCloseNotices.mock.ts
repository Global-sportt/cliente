import type { DayCloseNotice } from '../../../../src/api/dayCloseNotices';

export const notice: DayCloseNotice = {
  id: 'close-1',
  date: '2026-12-12',
  establishmentId: 'est-1',
  title: 'Cierre del 2026-12-12',
  body: '12 reservas · 1 no-show · 0 canceladas · $ 450.000',
  url: '/establecimientos/est-1/cierres/2026-12-12',
  createdAt: '2026-12-13T04:05:00.000Z',
};

export const makeCases = () => (['/panel/notificaciones']);

export const mockEstablishmentId = "est-1";

export const makeHttp200Items = () => ({
  status: 200,
  data: { items: [notice] },
});

export const makeExternal = () => ({
  ...notice,
  url: 'https://evil.test/cierres/2026-12-12',
});

export const makeHttp200Items2 = () => ({ status: 200, data: { items: [] } });

export const makeHttp200Items3 = () => ({
  status: 200,
  data: {
    items: [
      { ...notice, id: 'close-2', establishmentId: 'est-2' },
      { ...notice, id: 'close-3', date: '2026-02-31' },
    ],
  },
});

export const makeSectionInput = () => ({ canReadNotices: false });

export const makeSectionInput2 = () => ({ canOpenShiftDetail: false });

export const makeSectionInput3 = () => ({ establishmentId: null });

export const makePermissionDeniedError = () => ({
  status: 403,
  data: {
    status: 403,
    code: 'PERMISSION_DENIED' as const,
    message: 'Tu membresía no tiene permiso para esta acción.',
  },
});

export const makeHttp200Items4 = () => ({ status: 200, data: { items: [notice] } });

export const mockOwnDayCloseNotices = 'est-2';

export const makeOwnDayCloseNotices = () => ([{ ...notice, date: '12/12/2026' }]);
