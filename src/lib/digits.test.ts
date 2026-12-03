import { describe, expect, it } from 'vitest';
import { digitsOnly, formatThousandsDotSeparated } from './digits';

describe('digits', () => {
  it('digitsOnly elimina no numéricos y respeta maxLen', () => {
    expect(digitsOnly('1a2b3', 2)).toBe('12');
    expect(digitsOnly('+57 300')).toBe('57300');
  });

  it('formatThousandsDotSeparated agrupa de a tres', () => {
    expect(formatThousandsDotSeparated('1234567890')).toBe('1.234.567.890');
    expect(formatThousandsDotSeparated('12')).toBe('12');
  });
});