import type { ApiCreditDto } from '../../../src/api/credits';

export const apiCredit: ApiCreditDto = {
  id: 'cr-1',
  establishmentId: 'est-1',
  bookingId: 'bk-1',
  bookingPublicCode: 'R-77',
  debtor: { userId: 'cus-1', name: 'Ana Pérez', nationalId: '1020304050' },
  space: { id: 'space-1', name: 'Cancha Norte' },
  startsAt: '2026-12-05T15:00:00.000Z',
  endsAt: '2026-12-05T16:00:00.000Z',
  totalMinor: '9000000',
  paidMinor: '9000000',
  balanceMinor: '0',
  currency: 'COP',
  status: 'paid',
  createdAt: '2026-12-01T12:00:00.000Z',
  closedAt: '2026-12-04T18:00:00.000Z',
  payments: [
    {
      id: 'pay-2',
      amountMinor: '6000000',
      paymentMethod: 'transfer',
      paidAt: '2026-12-04T16:00:00.000Z',
      note: 'Saldo final',
      createdByUserId: 'user-1',
    },
    {
      id: 'pay-1',
      amountMinor: '3000000',
      paymentMethod: 'cash',
      paidAt: '2026-12-02T16:00:00.000Z',
      note: null,
      createdByUserId: 'user-1',
    },
  ],
};

export const makeHttp200Items = () => ({ status: 200, data: { items: [] } });

export const mockId = 'first';

export const makeHttp204Response = () => ({ status: 204 });

export const makeBlob = () => (['xlsx']);

export const mockEmail = 'first@example.test';

export const mockPassword = 'password';

export const mockEstablishmentId = 'est-1';

export const makeHttp200Items2 = () => ({
  status: 200,
  data: { items: [apiCredit], nextCursor: 'cur-2', hasMore: true },
});

export const makeClosedFetchCredits = () => ({
  nationalId: '1020',
  createdFrom: '2026-12-01',
  createdTo: '2026-12-31',
  status: 'closed' as const,
  limit: 25,
  cursor: 'cur-1',
});

export const makeBlob2 = () => ({
  type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
});

export const makeOpenFetchCreditsExport = () => ({
  nationalId: '1020',
  createdFrom: '2026-12-01',
  createdTo: '2026-12-31',
  status: 'open' as const,
});

export const makeHttp200ApiCredit = () => ({ status: 200, data: apiCredit });

export const mockRegisterCreditPayment = 'cr-1';

export const makeRegisterCreditPayment = () => ({ amountMinor: '5000000', method: 'cash' as const, note: 'Caja' });

export const mockRegisterCreditPayment2 = 'key-1';

export const mockBookingId = 'bk-1';

export const mockKeyId = 'key-2';

export const makeHttp200Response = () => ({
  status: 200,
  data: [
    {
      id: 'cus-0',
      displayName: 'Otro cliente',
      email: 'otro@example.test',
      phone: null,
      avatarUrl: null,
      bookingsCount: 1,
      lastBookingAt: '2026-12-01T12:00:00.000Z',
    },
    {
      id: 'cus-1',
      displayName: 'Ana Pérez',
      email: 'ana@example.test',
      phone: '+57 300 111 2233',
      avatarUrl: 'https://cdn.example.test/ana.jpg',
      bookingsCount: 3,
      lastBookingAt: '2026-12-05T12:00:00.000Z',
    },
  ],
});

export const mockCusId = 'cus-1';

export const makeHttp200Response2 = () => ({
  status: 200,
  data: [
    {
      id: 'cus-1',
      displayName: 'Ana Pérez',
      email: 'ana@example.test',
      phone: null,
      nationalId: '1012345678',
      birthDate: '1990-05-20T00:00:00.000Z',
      avatarUrl: null,
      bookingsCount: 1,
      lastBookingAt: '2026-12-05T12:00:00.000Z',
    },
  ],
});

export const makeHttp200Response3 = () => ({ status: 200, data: [] });

export const mockFetchCustomerProfile = 'cus-x';

export const makePermissionDeniedError = () => ({
  status: 403,
  data: { status: 403, code: 'PERMISSION_DENIED' as const, message: 'Sin permiso' },
});

export const makeClosedFetchCredits2 = () => ({
  limit: 25,
  cursor: 'cur-2',
  status: 'closed' as const,
  nationalId: '1020304050',
  createdFrom: '2026-12-01',
  createdTo: '2026-12-31',
});

export const makeOpenFetchCredits = () => ({ status: 'open' as const });

export const makeOpenId = () => ({
  id: 'cr-2',
  establishmentId: 'est-1',
  customerId: 'cus-2',
  debtorNationalId: '990111',
  customerName: null,
  spaceId: 'sp-2',
  spaceName: 'Cancha 2',
  startsAt: '2026-11-01T10:00:00.000Z',
  endsAt: '2026-11-01T11:00:00.000Z',
  totalMinor: 5000000,
  currency: 'COP' as const,
  status: 'open' as const,
  createdAt: '2026-11-01T09:00:00.000Z',
});

export const makePaidId = () => ({
  id: 'cr-3',
  establishmentId: 'est-1',
  debtor: {},
  space: {},
  startsAt: '2026-11-01T10:00:00.000Z',
  endsAt: '2026-11-01T11:00:00.000Z',
  totalMinor: 'no-es-numero',
  paidMinor: 'tampoco',
  balanceMinor: '-1',
  currency: 'COP' as const,
  status: 'paid' as const,
  createdAt: '2026-11-01T09:00:00.000Z',
  payments: [
    {
      id: 'pay-x',
      amountMinor: 'abc',
      // Sin método ni fechas: se asume efectivo y la fecha del listado.
      note: null,
    },
  ],
});

export const makeMapApiCredit = () => ({
  ...apiCredit,
  payments: [
    {
      id: 'pay-deleted',
      amountMinor: '9000000',
      paymentMethod: 'cash' as const,
      paidAt: '2026-12-04T16:00:00.000Z',
      note: null,
      // `SET NULL` en la API: la cuenta del autor se eliminó y el abono sigue.
      createdByUserId: null,
    },
  ],
});

export const makeIdAndAmountMinor = () => ({ id: 'p-2', amountMinor: '4000000', method: 'transfer' as const, paidAt: undefined });

export const makeIdAndAmountMinor2 = () => ({ id: 'p-1', amountMinor: '5000000', method: 'cash' as const, createdAt: undefined });

export const makeItemsAndNextCursor = () => ({
  items: [apiCredit],
  nextCursor: 'cur-9',
});

export const makeItemsAndHasMore = () => ({ items: [], hasMore: false });

export const makeUserIdAndName = () => ({ userId: 'cus-9', name: 'Luis' });

export const makeName = () => ({ name: null });

export const makeRegisterCreditPayment2 = () => ({ amountMinor: '1000', method: 'cash' as const });

export const mockRegisterCreditPayment3 = 'idem-1';

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/est-1/credits/cr-1/payments', method: 'post' as const });

export const sampleData = {
  fallback: 'fallback',
} as const;
