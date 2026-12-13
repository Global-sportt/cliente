import { describe, expect, it } from 'vitest';
import {
  dateInTimeZone,
  dayEndIso,
  dayKeyFromInstant,
  dayStartIso,
  monthStart,
  shiftDate,
  zoneOffsetMs,
} from './venueTime';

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

  // Colombia no tiene horario de verano: UTC-5 todo el año.
  it('calcula el offset de la sede', () => {
    expect(zoneOffsetMs('America/Bogota', new Date('2026-12-05T12:00:00.000Z'))).toBe(
      -5 * 60 * 60 * 1000,
    );
    expect(zoneOffsetMs('UTC', new Date('2026-12-05T12:00:00.000Z'))).toBe(0);
  });

  it('convierte una fecha local al primer y último instante de la sede', () => {
    expect(dayStartIso('2026-12-05', 'America/Bogota')).toBe(
      '2026-12-05T05:00:00.000Z',
    );
    expect(dayEndIso('2026-12-20', 'America/Bogota')).toBe(
      '2026-12-21T04:59:59.999Z',
    );
    // Zona con horario de verano: el offset del día manda, no el de hoy.
    expect(dayStartIso('2026-07-01', 'America/New_York')).toBe(
      '2026-07-01T04:00:00.000Z',
    );
  });

  it('devuelve la fecha local de un instante', () => {
    expect(dayKeyFromInstant('2026-12-13T04:59:59.999Z', 'America/Bogota')).toBe(
      '2026-12-12',
    );
    expect(dayKeyFromInstant('2026-12-13T05:00:00.000Z', 'America/Bogota')).toBe(
      '2026-12-13',
    );
  });
});