import { describe, expect, it } from 'vitest';
import {
  eventDurationLabel,
  eventDurationMinutes,
  formatEventDuration,
  timeToMinutes,
} from './ownerEvents';

describe('duración de los eventos del dueño', () => {
  it('convierte una hora local a minutos', () => {
    expect(timeToMinutes('08:15')).toBe(495);
    expect(timeToMinutes('00:00')).toBe(0);
    expect(timeToMinutes('23:59')).toBe(1439);
    expect(timeToMinutes('24:00')).toBeNull();
    expect(timeToMinutes('8:15')).toBeNull();
    expect(timeToMinutes('')).toBeNull();
  });

  it('calcula la duración de un inicio y fin propios', () => {
    expect(
      eventDurationMinutes({ startsAt: '08:15', endsAt: '09:45' }),
    ).toBe(90);
    expect(eventDurationMinutes({ startsAt: '09:00', endsAt: '10:30' })).toBe(90);
    // Un evento no cruza la medianoche y el fin debe ser posterior.
    expect(eventDurationMinutes({ startsAt: '22:00', endsAt: '01:00' })).toBeNull();
    expect(eventDurationMinutes({ startsAt: '09:00', endsAt: '09:00' })).toBeNull();
    expect(eventDurationMinutes({ startsAt: '', endsAt: '09:00' })).toBeNull();
  });

  it('formatea horas y minutos sin ceros de relleno', () => {
    expect(formatEventDuration(90)).toBe('1 h 30 min');
    expect(formatEventDuration(60)).toBe('1 h');
    expect(formatEventDuration(45)).toBe('45 min');
    expect(formatEventDuration(120)).toBe('2 h');
    expect(formatEventDuration(0)).toBe('');
    expect(formatEventDuration(null)).toBe('');
    expect(formatEventDuration(-30)).toBe('');
  });

  it('etiqueta el evento con su duración', () => {
    expect(eventDurationLabel({ startsAt: '18:30', endsAt: '20:00' })).toBe(
      '1 h 30 min',
    );
    expect(eventDurationLabel({ startsAt: '20:00', endsAt: '18:30' })).toBe('');
  });
});
