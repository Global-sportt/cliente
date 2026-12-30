import type { Credit, CreditListPage, CustomerProfile } from '../../../../src/api/credits';

export function credit(overrides: Partial<Credit> = {}): Credit {
  return {
    id: 'cr-open',
    establishmentId: 'est-1',
    customerId: 'cus-ana',
    debtorNationalId: '1020304050',
    customerName: 'Ana Pérez',
    spaceId: 'space-1',
    spaceName: 'Cancha Norte',
    bookingId: 'bk-1',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
    totalMinor: '90000',
    paidMinor: '30000',
    balanceMinor: '60000',
    currency: 'COP',
    status: 'open',
    createdAt: '2026-12-05T12:00:00.000Z',
    closedAt: null,
    payments: [
      {
        id: 'pay-1',
        creditId: 'cr-open',
        amountMinor: '30000',
        method: 'cash',
        settlesBalance: false,
        note: 'Abono inicial',
        createdAt: '2026-12-04T16:00:00.000Z',
        createdByUserId: 'user-1',
      },
    ],
    ...overrides,
  };
}

export const profiles: Record<string, CustomerProfile> = {
  'cus-ana': {
    id: 'cus-ana',
    displayName: 'Ana Pérez',
    email: 'ana@example.test',
    phone: null,
    nationalId: '1020304050',
    birthDate: '1990-04-18',
    photoUrl: null,
  },
  'cus-carlos': {
    id: 'cus-carlos',
    displayName: 'Carlos Ruiz',
    email: 'carlos@example.test',
    phone: null,
    nationalId: '79543210',
    birthDate: null,
    photoUrl: null,
  },
};

export function page(items: Credit[], overrides: Partial<CreditListPage> = {}): CreditListPage {
  return { items, nextCursor: null, hasMore: false, summary: {
    totalMinor: '0',
    paidMinor: '0',
    balanceMinor: '0',
    count: items.length,
    openCount: items.length,
    closedCount: 0,
  }, ...overrides };
}

export const makeClosedCredit = () => ({
  id: 'cr-settled',
  customerId: 'cus-carlos',
  customerName: 'Carlos Ruiz',
  debtorNationalId: '79543210',
  totalMinor: '50000',
  paidMinor: '50000',
  balanceMinor: '0',
  status: 'closed' as const,
  closedAt: '2026-12-06T17:00:00.000Z',
  payments: [
    {
      id: 'pay-2',
      creditId: 'cr-settled',
      amountMinor: '50000',
      method: 'transfer' as const,
      settlesBalance: true,
      note: null,
      createdAt: '2026-12-06T16:00:00.000Z',
      createdByUserId: 'user-1',
    },
  ],
});

export const makeCases = () => ['/panel/cartera'];

export const makeBlob = () => ['xlsx'];

export const makeCedulaDelDeudorInput = () => ({
  target: { value: 'CC 1.020' },
});

export const makeCreadoDesdeInput = () => ({
  target: { value: '2026-12-01' },
});

export const makeCreadoHastaInput = () => ({
  target: { value: '2026-12-31' },
});

export const makeCedulaDelDeudorInput2 = () => ({
  target: { value: '1020' },
});

export const makeSessionChangedError = () => ({
  status: 401,
  code: 'SESSION_CHANGED' as const,
  message: 'La sesión cambió durante la solicitud.',
});

export const makeMontoInput = () => ({ target: { value: '10000' } });

export const mockPhotoUrl = 'https://cdn.example.test/ana.jpg';

export const copCurrency = 'COP';
export const usdCredit = credit({ currency: 'USD', totalMinor: '10000', paidMinor: '0', balanceMinor: '10000' });
