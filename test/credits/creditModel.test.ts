import { scaledCreditInputs } from './mocks/creditModel.mock';
import {
  sampleData,
  TZ,
  credit,
  makeOpenNormalizeCreditFilters,
  mockCreatedFrom,
  mockCreatedTo,
  mockCreatedFrom2,
  mockCreatedFrom3,
  makeAllCreditFiltersKey,
  makeCredit,
  makeOpenMatchesCreditFilters,
  makeOpenMatchesCreditFilters2,
  makeAllMatchesCreditFilters,
  makeClosedMatchesCreditFilters,
  makeCreditBalanceMinor,
  makeCreditBalanceMinor2,
  makeOpenCanCloseCredit,
  makeOpenCanCloseCredit2,
  makeClosedCanCloseCredit,
  makeClosedSummarizeCredits,
  makeMixedSummarizeCredits,
  mockCompletedYears,
  mockCompletedYears2,
  mockCompletedYears3,
  mockCompletedYears4,
  mockCompletedYears5,
  mockCompletedYears6,
  mockAgeLabel,
} from './mocks/creditModel.mock';
import { afterEach, describe, expect, it } from 'vitest';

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
  summarizeCreditsByCurrency,
  toCreditApiFilters,
} from '../../src/credits/creditModel';

describe('filtros de la cartera', () => {
  it('normaliza la cédula a dígitos y recorta el rango', () => {
    expect(
      normalizeCreditFilters(makeOpenNormalizeCreditFilters()),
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
    expect(isCreditRangeInvalid({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedFrom, createdTo: mockCreatedTo })).toBe(true);
    expect(isCreditRangeInvalid({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedTo, createdTo: mockCreatedFrom })).toBe(false);
    expect(isCreditRangeInvalid({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedTo })).toBe(false);
  });

  it('acota el rango de creación a 366 días como la API', () => {
    expect(
      creditRangeDays({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedFrom2, createdTo: mockCreatedFrom }),
    ).toBe(365);
    expect(
      isCreditRangeTooLong({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedFrom3, createdTo: mockCreatedFrom }),
    ).toBe(true);
    expect(
      isCreditRangeTooLong({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedTo, createdTo: mockCreatedFrom }),
    ).toBe(false);
    expect(creditRangeDays({ ...EMPTY_CREDIT_FILTERS, createdFrom: mockCreatedTo })).toBeNull();
  });

  it('usa el vocabulario del contrato para el estado', () => {
    expect(CREDIT_STATUS_LABEL).toEqual({ open: 'Pendiente', closed: 'Pagado' });
  });

  it('arma una clave estable y distinta por combinación', () => {
    const left = creditFiltersKey(makeAllCreditFiltersKey());
    expect(left).toBe(creditFiltersKey({ nationalId: '1', createdFrom: '2026-12-01', createdTo: '', status: 'all' }));
    expect(left).not.toBe(creditFiltersKey({ nationalId: '1', createdFrom: '2026-12-02', createdTo: '', status: 'all' }));
  });

  it('combina cédula, rango de creación y estado con AND', () => {
    const row = credit(makeCredit());
    expect(
      matchesCreditFilters(row, makeOpenMatchesCreditFilters(), TZ),
    ).toBe(true);
    expect(
      matchesCreditFilters(row, makeOpenMatchesCreditFilters2(), TZ),
    ).toBe(false);
    expect(
      matchesCreditFilters(row, makeAllMatchesCreditFilters(), TZ),
    ).toBe(false);
    expect(
      matchesCreditFilters(row, makeClosedMatchesCreditFilters(), TZ),
    ).toBe(false);
  });
});

describe('montos y saldo', () => {
  it('calcula el saldo y nunca lo deja negativo', () => {
    expect(creditBalanceMinor(makeCreditBalanceMinor())).toBe('6000000');
    expect(creditBalanceMinor(makeCreditBalanceMinor2())).toBe('0');
  });

  it('solo permite cerrar un crédito abierto con saldo cero', () => {
    expect(canCloseCredit(makeOpenCanCloseCredit())).toBe(true);
    expect(canCloseCredit(makeOpenCanCloseCredit2())).toBe(false);
    expect(canCloseCredit(makeClosedCanCloseCredit())).toBe(false);
  });

  it('resume total, abonado, saldo y estados', () => {
    const summary = summarizeCredits(makeClosedSummarizeCredits());
    expect(summary).toEqual({
      totalMinor: '18000000',
      paidMinor: '12000000',
      balanceMinor: '6000000',
      count: 2,
      openCount: 1,
      closedCount: 1,
    });
  });

  it('agrupa los totales por la moneda de cada crédito', () => {
    expect(summarizeCreditsByCurrency(makeMixedSummarizeCredits())).toEqual([
      {
        currency: 'COP',
        totalMinor: '9010000',
        paidMinor: '3000000',
        balanceMinor: '6010000',
      },
      {
        currency: 'USD',
        totalMinor: '10000',
        paidMinor: '4000',
        balanceMinor: '6000',
      },
    ]);
    expect(summarizeCreditsByCurrency([])).toEqual([]);
  });

  it('convierte pesos escritos por la persona a unidades menores', () => {
    expect(pesosToMinor(sampleData.amountWithPoint)).toBe('45000');
    expect(pesosToMinor(sampleData.amountInput)).toBe('1200');
    expect(pesosToMinor(sampleData.zeroAmount)).toBeNull();
    expect(pesosToMinor(sampleData.emptyText)).toBeNull();
    expect(minorToPesosInput(sampleData.amountInput2)).toBe('60000');
  });

  it('rechaza signos y decimales que COP no admite antes de limpiar separadores', () => {
    expect(pesosToMinor(sampleData.negativeAmount)).toBeNull();
    expect(pesosToMinor(sampleData.pesosToMinorInput)).toBeNull();
    expect(pesosToMinor(sampleData.negativeAmount2)).toBeNull();
    expect(pesosToMinor(sampleData.amountWithComma)).toBeNull();
    expect(pesosToMinor(sampleData.amountWithPoint2)).toBeNull();
    expect(pesosToMinor(sampleData.amountWithComma2)).toBeNull();
    expect(pesosToMinor(sampleData.pesosToMinorInput2)).toBeNull();
    expect(pesosToMinor(sampleData.pesosToMinorInput3)).toBeNull();
    expect(pesosToMinor(sampleData.amountWithComma3)).toBeNull();
  });

  it('conserva los formatos válidos de miles', () => {
    expect(pesosToMinor(sampleData.amountInput3)).toBe('45000');
    expect(pesosToMinor(sampleData.amountWithPoint3)).toBe('45000');
    expect(pesosToMinor(sampleData.pesosToMinorInput4)).toBe('1200');
    expect(pesosToMinor(sampleData.amountWithPoint4)).toBe('1000000');
  });

  it('acepta decimales solo en monedas que los tienen', () => {
    expect(currencyDecimals(sampleData.currencyCOP)).toBe(0);
    expect(currencyDecimals(sampleData.usd)).toBe(2);
    expect(currencyDecimals(null)).toBe(0);
    expect(amountToMinor(sampleData.amountWithComma, sampleData.currencyUSD)).toBe('150');
    expect(amountToMinor(sampleData.amountWithComma4, sampleData.currencyUSD)).toBe('50');
    expect(amountToMinor(sampleData.amountWithComma2, sampleData.currencyUSD)).toBe('123450');
    expect(amountToMinor(sampleData.amountWithComma5, sampleData.currencyUSD)).toBe('123450');
    expect(amountToMinor(sampleData.amountWithPoint5, sampleData.currencyUSD)).toBe('123400');
    expect(amountToMinor(sampleData.negativeAmount3, sampleData.currencyUSD)).toBeNull();
    expect(amountToMinor(sampleData.amountWithComma6, sampleData.currencyUSD)).toBeNull();
    expect(amountToMinor(sampleData.amountWithComma, sampleData.currencyCOP)).toBeNull();
  });

  it('respeta los decimales de monedas de 3 y 4 dígitos', () => {
    expect(amountToMinor('1.000', 'KWD')).toBe('1000');
    expect(amountToMinor('1.000.000', 'KWD')).toBe('1000000000');
    expect(amountToMinor('1500,500', 'KWD')).toBe('1500500');
    expect(amountToMinor('1,2345', 'CLF')).toBe('12345');
    expect(amountToMinor('1.23', 'CLF')).toBe('12300');
  });

  it('rechaza fracciones con caracteres no numéricos', () => {
    expect(amountToMinor("1,2'3", sampleData.currencyUSD)).toBeNull();
    expect(amountToMinor("1,2'3", 'KWD')).toBeNull();
  });

  it('formatea el saldo con los decimales de la moneda', () => {
    expect(minorToPesosInput(sampleData.amountInput2)).toBe('60000');
    expect(minorToPesosInput(sampleData.amountInput4, sampleData.currencyUSD)).toBe('1,50');
    expect(minorToPesosInput(sampleData.amountInput5, sampleData.currencyUSD)).toBe('150');
  });

  it('valida el abono con la moneda del crédito', () => {
    expect(paymentAmountError(sampleData.amountWithComma, sampleData.amountInput2, sampleData.currencyUSD)).toBeNull();
    expect(paymentAmountError(sampleData.amountWithComma, sampleData.amountInput2)).toBe('EMPTY');
    expect(
      paymentAmountErrorMessage(
        sampleData.exceedsBalance,
        sampleData.amountInput2,
        sampleData.currencyUSD,
      ),
    ).toContain('600 USD');
  });

  it('rechaza abonos vacíos o por encima del saldo', () => {
    expect(paymentAmountError(sampleData.emptyText, sampleData.amountInput2)).toBe('EMPTY');
    expect(paymentAmountError(sampleData.amountInput6, sampleData.amountInput2)).toBe('EXCEEDS_BALANCE');
    expect(paymentAmountError(sampleData.amountInput7, sampleData.amountInput2)).toBeNull();
    expect(paymentAmountErrorMessage(sampleData.exceedsBalance, sampleData.amountInput2)).toContain('60000');
  });
});

describe('edad cumplida', () => {
  it('cuenta los años cumplidos a la fecha de hoy', () => {
    expect(completedYears(mockCompletedYears, mockCompletedYears2)).toBe(36);
    expect(completedYears(mockCompletedYears3, mockCompletedYears2)).toBe(35);
    expect(completedYears(mockCompletedYears4, mockCompletedYears2)).toBe(36);
  });

  it('sin fecha válida no registra edad', () => {
    expect(completedYears(null, mockCompletedYears2)).toBeNull();
    expect(completedYears(sampleData.emptyText, mockCompletedYears2)).toBeNull();
    expect(completedYears(mockCompletedYears5, mockCompletedYears2)).toBeNull();
    expect(completedYears(mockCompletedYears6, mockCompletedYears2)).toBeNull();
    expect(ageLabel(null, mockCompletedYears2)).toBe('Sin registrar');
    expect(ageLabel(mockCompletedYears, mockCompletedYears2)).toBe('36 años');
    expect(ageLabel(mockAgeLabel, mockCompletedYears2)).toBe('1 año');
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

describe('agrupación y fracciones en monedas de escala alta', () => {
  it.each(scaledCreditInputs)('$currency interpreta $text sin cambiar su importe', ({ currency, text, minor }) => {
    expect(amountToMinor(text, currency)).toBe(minor);
    expect(amountToMinor(minorToPesosInput(minor, currency), currency)).toBe(minor);
  });
});
