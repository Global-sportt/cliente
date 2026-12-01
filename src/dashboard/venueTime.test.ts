import { describe, expect, it } from 'vitest';
import { dateInTimeZone, monthStart, shiftDate } from './venueTime';

describe('venueTime', () => {
  it('formatea fecha en zona horaria', () => {
    const instant = new Date('2026-03-15T12:00:00.000Z');
    expect(dateInTimeZone('America/Bogota', instant)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('desplaza fechas YYYY-MM-DD', () => {
    expect(shiftDate('2026-01-31', 1)).toBe('2026-02-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('monthStart fija día 01', () => {
    expect(monthStart('2026-05-17')).toBe('2026-05-01');
  });
});