import type { Credit } from '../../../../src/api/credits';

export function credit(overrides: Partial<Credit> = {}): Credit {
  return {
    id: 'cr-1',
    establishmentId: 'est-1',
    customerId: 'cus-1',
    debtorNationalId: '1020304050',
    customerName: 'Ana Pérez',
    spaceId: 'space-1',
    spaceName: 'Cancha Norte',
    bookingId: 'bk-1',
    startsAt: '2026-12-05T15:00:00.000Z',
    endsAt: '2026-12-05T16:00:00.000Z',
    totalMinor: '9000000',
    paidMinor: '3000000',
    balanceMinor: '6000000',
    currency: 'COP',
    status: 'open',
    createdAt: '2026-12-05T12:00:00.000Z',
    closedAt: null,
    payments: [],
    ...overrides,
  };
}

export const mockEstablishmentId = "est-1";

export const makeCredit = () => ({ paidMinor: '8000000', balanceMinor: '1000000' });

export const makeCredit2 = () => ({ id: 'cr-1' });

export const makeCredit3 = () => ({ id: 'cr-2', customerName: 'Otro cliente' });

export const makeInput = () => ({ target: { value: '70000' } });

export const makeClosedCredit = () => ({ id: 'cr-1', status: 'closed' as const, paidMinor: '9000000', balanceMinor: '0' });

export const makeCredit4 = () => ({ paidMinor: '4000000', balanceMinor: '5000000' });

export const makeInput2 = () => ({ target: { value: 'transferencia' } });

export const makeCredit5 = () => ({ id: 'credit-2', spaceName: 'Cancha Sur' });

export const sampleData = {
  submitPaymentInput: '50000',
  submitPaymentInput2: '30000',
  notaDelPrimerCredito: 'nota del primer crédito',
} as const;
