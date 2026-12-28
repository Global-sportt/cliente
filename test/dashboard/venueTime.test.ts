import {
  sampleData,
  mockDate,
  mockShiftDate,
  mockShiftDate2,
  mockMonthStart,
  mockDate2,
  mockDayStartIso,
  mockDayEndIso,
  mockDayStartIso2,
  mockDayKeyFromInstant,
  mockDayKeyFromInstant2,
} from './mocks/venueTime.mock';
import { describe, expect, it } from 'vitest';
import {
  dateInTimeZone,
  dayEndIso,
  dayKeyFromInstant,
  dayStartIso,
  monthStart,
  shiftDate,
  zoneOffsetMs,
} from '../../src/dashboard/venueTime';

describe('venueTime', () => {
  it('formatea fecha en zona horaria', () => {
    const instant = new Date(mockDate);
    expect(dateInTimeZone(sampleData.americaBogota, instant)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('desplaza fechas YYYY-MM-DD', () => {
    expect(shiftDate(mockShiftDate, sampleData.shiftDateValue)).toBe('2026-02-01');
    expect(shiftDate(mockShiftDate2, -1)).toBe('2026-02-28');
  });

  it('monthStart fija día 01', () => {
    expect(monthStart(mockMonthStart)).toBe('2026-05-01');
  });

  // Colombia no tiene horario de verano: UTC-5 todo el año.
  it('calcula el offset de la sede', () => {
    expect(zoneOffsetMs(sampleData.americaBogota, new Date(mockDate2))).toBe(
      -5 * 60 * 60 * 1000,
    );
    expect(zoneOffsetMs(sampleData.currencyUTC, new Date(mockDate2))).toBe(0);
  });

  it('convierte una fecha local al primer y último instante de la sede', () => {
    expect(dayStartIso(mockDayStartIso, sampleData.americaBogota)).toBe(
      '2026-12-05T05:00:00.000Z',
    );
    expect(dayEndIso(mockDayEndIso, sampleData.americaBogota)).toBe(
      '2026-12-21T04:59:59.999Z',
    );
    // Zona con horario de verano: el offset del día manda, no el de hoy.
    expect(dayStartIso(mockDayStartIso2, sampleData.americaNewYork)).toBe(
      '2026-07-01T04:00:00.000Z',
    );
  });

  it('devuelve la fecha local de un instante', () => {
    expect(dayKeyFromInstant(mockDayKeyFromInstant, sampleData.americaBogota)).toBe(
      '2026-12-12',
    );
    expect(dayKeyFromInstant(mockDayKeyFromInstant2, sampleData.americaBogota)).toBe(
      '2026-12-13',
    );
  });
});