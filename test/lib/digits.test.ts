import { digitInputs } from './mocks/digits.mock';
import { describe, expect, it } from 'vitest';
import { digitsOnly, formatThousandsDotSeparated } from '../../src/lib/digits';

describe('digits', () => {
  it('digitsOnly elimina no numéricos y respeta maxLen', () => {
    expect(digitsOnly(digitInputs.mixed, digitInputs.limit)).toBe('12');
    expect(digitsOnly(digitInputs.phone)).toBe('57300');
  });

  it('formatThousandsDotSeparated agrupa de a tres', () => {
    expect(formatThousandsDotSeparated(digitInputs.long)).toBe('1.234.567.890');
    expect(formatThousandsDotSeparated(digitInputs.short)).toBe('12');
  });
});