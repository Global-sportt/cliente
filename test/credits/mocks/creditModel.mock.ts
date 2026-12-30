import type { Credit } from '../../../src/api/credits';

export const TZ = 'America/Bogota';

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

export const makeOpenNormalizeCreditFilters = () => ({
  nationalId: 'CC 1.020-304',
  createdFrom: ' 2026-12-01 ',
  createdTo: '2026-12-31',
  status: 'open' as const,
});

export const mockCreatedFrom = '2026-12-31';

export const mockCreatedTo = '2026-12-01';

export const mockCreatedFrom2 = '2026-01-01';

export const mockCreatedFrom3 = '2025-01-01';

export const makeAllCreditFiltersKey = () => ({ nationalId: '1', createdFrom: '2026-12-01', createdTo: '', status: 'all' as const });

export const makeCredit = () => ({ createdAt: '2026-12-05T12:00:00.000Z' });

export const makeOpenMatchesCreditFilters = () => ({ nationalId: '1020', createdFrom: '2026-12-01', createdTo: '2026-12-31', status: 'open' as const });

export const makeOpenMatchesCreditFilters2 = () => ({ nationalId: '9999', createdFrom: '2026-12-01', createdTo: '2026-12-31', status: 'open' as const });

export const makeAllMatchesCreditFilters = () => ({ nationalId: '1020', createdFrom: '2026-12-06', createdTo: '', status: 'all' as const });

export const makeClosedMatchesCreditFilters = () => ({ nationalId: '', createdFrom: '', createdTo: '', status: 'closed' as const });

export const makeCreditBalanceMinor = () => ({ totalMinor: '9000000', paidMinor: '3000000' });

export const makeCreditBalanceMinor2 = () => ({ totalMinor: '9000000', paidMinor: '12000000' });

export const makeOpenCanCloseCredit = () => ({ status: 'open' as const, balanceMinor: '0' });

export const makeOpenCanCloseCredit2 = () => ({ status: 'open' as const, balanceMinor: '1' });

export const makeClosedCanCloseCredit = () => ({ status: 'closed' as const, balanceMinor: '0' });

export const makeClosedSummarizeCredits = () => [
  credit(),
  credit({
    id: 'cr-2',
    status: 'closed' as const,
    paidMinor: '9000000',
    balanceMinor: '0',
  }),
];

export const makeMixedSummarizeCredits = () => [
  credit(),
  credit({
    id: 'cr-usd',
    currency: 'USD',
    totalMinor: '10000',
    paidMinor: '4000',
    balanceMinor: '6000',
  }),
  credit({
    id: 'cr-2',
    totalMinor: '10000',
    paidMinor: '0',
    balanceMinor: '10000',
  }),
];

export const mockCompletedYears = '1990-04-18';

export const mockCompletedYears2 = '2026-12-13';

export const mockCompletedYears3 = '1990-12-20';

export const mockCompletedYears4 = '1990-12-13';

export const mockCompletedYears5 = '1990-13-40';

export const mockCompletedYears6 = '2030-01-01';

export const mockAgeLabel = '2025-12-13';

export const sampleData = {
  amountWithPoint: '45.000',
  amountInput: ' 1 200 ',
  zeroAmount: '0',
  emptyText: '',
  amountInput2: '60000',
  negativeAmount: '-100',
  pesosToMinorInput: '+100',
  negativeAmount2: '-45.000',
  amountWithComma: '1,50',
  amountWithPoint2: '1.50',
  amountWithComma2: '1.234,50',
  pesosToMinorInput2: '$ 45.000',
  pesosToMinorInput3: '1e5',
  amountWithComma3: '45,0000',
  amountInput3: '45000',
  amountWithPoint3: ' 45.000 ',
  pesosToMinorInput4: "1'200",
  amountWithPoint4: '1.000.000',
  currencyCOP: 'COP',
  usd: ' usd ',
  currencyUSD: 'USD',
  amountWithComma4: '0,50',
  amountWithComma5: '1,234.50',
  amountWithPoint5: '1.234',
  negativeAmount3: '-1,50',
  amountWithComma6: '1,2345',
  amountInput4: '150',
  amountInput5: '15000',
  exceedsBalance: 'EXCEEDS_BALANCE',
  amountInput6: '60001',
  amountInput7: '60000',
} as const;

export const scaledCreditInputs = [
  { currency: 'KWD', text: '1.000.000', minor: '1000000000' },
  { currency: 'CLF', text: '1.000.000', minor: '10000000000' },
  { currency: 'KWD', text: '1,000,000', minor: '1000000000' },
  { currency: 'CLF', text: '1,000,000', minor: '10000000000' },
  { currency: 'KWD', text: '1500,500', minor: '1500500' },
  { currency: 'CLF', text: '1500,5000', minor: '15005000' },
  { currency: 'KWD', text: '1.000', minor: '1000' },
  { currency: 'CLF', text: '1.000', minor: '10000' },
];
