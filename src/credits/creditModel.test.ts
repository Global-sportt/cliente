import { afterEach, describe, expect, it } from 'vitest';
import type { Credit } from '../api/credits';
import {
  CREDIT_STATUS_LABEL,
  EMPTY_CREDIT_FILTERS,
  ageLabel,
  amountToMinor,
  canCloseCredit,
  completedYears,
  creditBalanceMinor,
  creditFiltersKey,
  creditRangeDays,
  currencyDecimals,
  isCreditRangeInvalid,
  isCreditRangeTooLong,
  matchesCreditFilters,
  minorToPesosInput,
  normalizeCreditFilters,
  newIdempotencyKey,
  paymentAmountError,
  paymentAmountErrorMessage,
  pesosToMinor,
  summarizeCredits,
  toCreditApiFilters,
} from './creditModel';

const TZ = 'America/Bogota';

function credit(overrides: Partial<Credit> = {}): Credit {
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

describe('filtros de la cartera', () => {
  it('normaliza la cédula a dígitos y recorta el rango', () => {
    expect(
      normalizeCreditFilters({
        nationalId: 'CC 1.020-304',
        createdFrom: ' 2026-12-01 ',
        createdTo: '2026-12-31',
        status: 'open',
      }),
    ).toEqual({
      nationalId: '1020304',
      createdFrom: '2026-12-01',
      createdTo: '2026-12-31',
      status: 'open',
    });
  });

  it('no envía `all` ni campos vacíos a la API', () => {
    expect(toCreditApiFilters(EMPTY_CREDIT_FILTERS)).toEqual({
      nationalId: undefined,
      createdFrom: undefined,
      createdTo: undefined,
      status: undefined,
    });
    expect(
      toCreditApiFilters({ nationalId: '1020', createdFrom: '', createdTo: '', status: 'closed' }),
    ).toMatchObject({ nationalId: '1020', status: 'closed' });
  });

  it('detecta un rango invertido sin consultar', () => {
    expect(isCreditRangeInvalid({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2026-12-31', createdTo: '2026-12-01' })).toBe(true);
    expect(isCreditRangeInvalid({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2026-12-01', createdTo: '2026-12-31' })).toBe(false);
    expect(isCreditRangeInvalid({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2026-12-01' })).toBe(false);
  });

  it('acota el rango de creación a 366 días como la API', () => {
    expect(
      creditRangeDays({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2026-01-01', createdTo: '2026-12-31' }),
    ).toBe(365);
    expect(
      isCreditRangeTooLong({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2025-01-01', createdTo: '2026-12-31' }),
    ).toBe(true);
    expect(
      isCreditRangeTooLong({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2026-12-01', createdTo: '2026-12-31' }),
    ).toBe(false);
    expect(creditRangeDays({ ...EMPTY_CREDIT_FILTERS, createdFrom: '2026-12-01' })).toBeNull();
  });

  it('usa el vocabulario del contrato para el estado', () => {
    expect(CREDIT_STATUS_LABEL).toEqual({ open: 'Pendiente', closed: 'Pagado' });
  });

  it('arma una clave estable y distinta por combinación', () => {
    const left = creditFiltersKey({ nationalId: '1', createdFrom: '2026-12-01', createdTo: '', status: 'all' });
    expect(left).toBe(creditFiltersKey({ nationalId: '1', createdFrom: '2026-12-01', createdTo: '', status: 'all' }));
    expect(left).not.toBe(creditFiltersKey({ nationalId: '1', createdFrom: '2026-12-02', createdTo: '', status: 'all' }));
  });

  it('combina cédula, rango de creación y estado con AND', () => {
    const row = credit({ createdAt: '2026-12-05T12:00:00.000Z' });
    expect(
      matchesCreditFilters(row, { nationalId: '1020', createdFrom: '2026-12-01', createdTo: '2026-12-31', status: 'open' }, TZ),
    ).toBe(true);
    expect(
      matchesCreditFilters(row, { nationalId: '9999', createdFrom: '2026-12-01', createdTo: '2026-12-31', status: 'open' }, TZ),
    ).toBe(false);
    expect(
      matchesCreditFilters(row, { nationalId: '1020', createdFrom: '2026-12-06', createdTo: '', status: 'all' }, TZ),
    ).toBe(false);
    expect(
      matchesCreditFilters(row, { nationalId: '', createdFrom: '', createdTo: '', status: 'closed' }, TZ),
    ).toBe(false);
  });
});

describe('montos y saldo', () => {
  it('calcula el saldo y nunca lo deja negativo', () => {
    expect(creditBalanceMinor({ totalMinor: '9000000', paidMinor: '3000000' })).toBe('6000000');
    expect(creditBalanceMinor({ totalMinor: '9000000', paidMinor: '12000000' })).toBe('0');
  });

  it('solo permite cerrar un crédito abierto con saldo cero', () => {
    expect(canCloseCredit({ status: 'open', balanceMinor: '0' })).toBe(true);
    expect(canCloseCredit({ status: 'open', balanceMinor: '1' })).toBe(false);
    expect(canCloseCredit({ status: 'closed', balanceMinor: '0' })).toBe(false);
  });

  it('resume total, abonado, saldo y estados', () => {
    const summary = summarizeCredits([
      credit(),
      credit({ id: 'cr-2', status: 'closed', paidMinor: '9000000', balanceMinor: '0' }),
    ]);
    expect(summary).toEqual({
      totalMinor: '18000000',
      paidMinor: '12000000',
      balanceMinor: '6000000',
      count: 2,
      openCount: 1,
      closedCount: 1,
    });
  });

  it('convierte pesos escritos por la persona a unidades menores', () => {
    expect(pesosToMinor('45.000')).toBe('4500000');
    expect(pesosToMinor(' 1 200 ')).toBe('120000');
    expect(pesosToMinor('0')).toBeNull();
    expect(pesosToMinor('')).toBeNull();
    expect(minorToPesosInput('6000000')).toBe('60000');
  });

  it('rechaza signos y decimales que COP no admite antes de limpiar separadores', () => {
    expect(pesosToMinor('-100')).toBeNull();
    expect(pesosToMinor('+100')).toBeNull();
    expect(pesosToMinor('-45.000')).toBeNull();
    expect(pesosToMinor('1,50')).toBeNull();
    expect(pesosToMinor('1.50')).toBeNull();
    expect(pesosToMinor('1.234,50')).toBeNull();
    expect(pesosToMinor('$ 45.000')).toBeNull();
    expect(pesosToMinor('1e5')).toBeNull();
    expect(pesosToMinor('45,0000')).toBeNull();
  });

  it('conserva los formatos válidos de miles', () => {
    expect(pesosToMinor('45000')).toBe('4500000');
    expect(pesosToMinor(' 45.000 ')).toBe('4500000');
    expect(pesosToMinor("1'200")).toBe('120000');
    expect(pesosToMinor('1.000.000')).toBe('100000000');
  });

  it('acepta decimales solo en monedas que los tienen', () => {
    expect(currencyDecimals('COP')).toBe(0);
    expect(currencyDecimals(' usd ')).toBe(2);
    expect(currencyDecimals(null)).toBe(2);
    expect(amountToMinor('1,50', 'USD')).toBe('150');
    expect(amountToMinor('0,50', 'USD')).toBe('50');
    expect(amountToMinor('1.234,50', 'USD')).toBe('123450');
    expect(amountToMinor('1,234.50', 'USD')).toBe('123450');
    expect(amountToMinor('1.234', 'USD')).toBe('123400');
    expect(amountToMinor('-1,50', 'USD')).toBeNull();
    expect(amountToMinor('1,2345', 'USD')).toBeNull();
    expect(amountToMinor('1,50', 'COP')).toBeNull();
  });

  it('formatea el saldo con los decimales de la moneda', () => {
    expect(minorToPesosInput('6000000')).toBe('60000');
    expect(minorToPesosInput('150', 'USD')).toBe('1,50');
    expect(minorToPesosInput('15000', 'USD')).toBe('150');
  });

  it('valida el abono con la moneda del crédito', () => {
    expect(paymentAmountError('1,50', '6000000', 'USD')).toBeNull();
    expect(paymentAmountError('1,50', '6000000')).toBe('EMPTY');
    expect(paymentAmountErrorMessage('EXCEEDS_BALANCE', '6000000', 'USD')).toContain('60000 USD');
  });

  it('rechaza abonos vacíos o por encima del saldo', () => {
    expect(paymentAmountError('', '6000000')).toBe('EMPTY');
    expect(paymentAmountError('60001', '6000000')).toBe('EXCEEDS_BALANCE');
    expect(paymentAmountError('60000', '6000000')).toBeNull();
    expect(paymentAmountErrorMessage('EXCEEDS_BALANCE', '6000000')).toContain('60000');
  });
});

describe('edad cumplida', () => {
  it('cuenta los años cumplidos a la fecha de hoy', () => {
    expect(completedYears('1990-04-18', '2026-12-13')).toBe(36);
    expect(completedYears('1990-12-20', '2026-12-13')).toBe(35);
    expect(completedYears('1990-12-13', '2026-12-13')).toBe(36);
  });

  it('sin fecha válida no registra edad', () => {
    expect(completedYears(null, '2026-12-13')).toBeNull();
    expect(completedYears('', '2026-12-13')).toBeNull();
    expect(completedYears('1990-13-40', '2026-12-13')).toBeNull();
    expect(completedYears('2030-01-01', '2026-12-13')).toBeNull();
    expect(ageLabel(null, '2026-12-13')).toBe('Sin registrar');
    expect(ageLabel('1990-04-18', '2026-12-13')).toBe('36 años');
    expect(ageLabel('2025-12-13', '2026-12-13')).toBe('1 año');
  });
});

describe('clave de idempotencia', () => {
  const realCrypto = globalThis.crypto;
  const replaceCrypto = (value: unknown) => {
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      writable: true,
      value,
    });
  };

  afterEach(() => replaceCrypto(realCrypto));

  it('usa randomUUID cuando el navegador lo expone', () => {
    expect(newIdempotencyKey()).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('cae a getRandomValues cuando no hay randomUUID', () => {
    replaceCrypto({ getRandomValues: realCrypto.getRandomValues.bind(realCrypto) });
    const first = newIdempotencyKey();
    const second = newIdempotencyKey();
    expect(first).toMatch(/^credit-\d+-[0-9a-f]{32}$/);
    expect(first).not.toBe(second);
  });

  it('mantiene el formato y la unicidad sin Web Crypto', () => {
    replaceCrypto({});
    const first = newIdempotencyKey();
    const second = newIdempotencyKey();
    expect(first).toMatch(/^credit-\d+-[0-9a-f]+$/);
    expect(first).not.toBe(second);
  });
});
