import { describe, expect, it } from 'vitest';
import {
  amountInputToMinor,
  currencyExponent,
  minorToMajor,
  minorToDecimalText,
  majorToMinor,
} from '../../src/lib/money';
import { moneyCases, invalidCop, exactMoneyTextCases } from './mocks/money.mock';

describe('contrato compartido con la API', () => {
  it.each(moneyCases)('$currency conserva entrada, almacenamiento y presentación', (sample) => {
    expect(currencyExponent(sample.currency)).toBe(sample.decimals);
    expect(minorToDecimalText(sample.minor, sample.currency)).toBe(sample.input);
    expect(amountInputToMinor(sample.input, sample.currency)).toBe(sample.minor);
    expect(minorToMajor(sample.minor, sample.currency)).toBe(sample.major);
    expect(majorToMinor(sample.major, sample.currency)).toBe(sample.minor);
  });
  it.each(invalidCop)('rechaza COP no entero o inseguro %s', (input) => {
    expect(amountInputToMinor(input, 'COP')).toBeNull();
  });
});

it.each(exactMoneyTextCases)('preserva texto exacto $text', ({ minor, currency, text }) => {
  expect(minorToDecimalText(minor, currency)).toBe(text);
});
