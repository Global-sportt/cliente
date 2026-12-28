import {
  sampleData,
  makeEventDurationMinutes,
  makeEventDurationMinutes2,
  makeEventDurationMinutes3,
  makeEventDurationMinutes4,
  makeEventDurationMinutes5,
  makeEventDurationLabel,
  makeEventDurationLabel2,
} from './mocks/ownerEvents.mock';
import { describe, expect, it } from 'vitest';
import {
  eventDurationLabel,
  eventDurationMinutes,
  formatEventDuration,
  timeToMinutes,
} from '../../src/mocks/ownerEvents';

describe('duración de los eventos del dueño', () => {
  it('convierte una hora local a minutos', () => {
    expect(timeToMinutes(sampleData.time)).toBe(495);
    expect(timeToMinutes(sampleData.time2)).toBe(0);
    expect(timeToMinutes(sampleData.time3)).toBe(1439);
    expect(timeToMinutes(sampleData.time4)).toBeNull();
    expect(timeToMinutes(sampleData.time5)).toBeNull();
    expect(timeToMinutes(sampleData.emptyText)).toBeNull();
  });

  it('calcula la duración de un inicio y fin propios', () => {
    expect(
      eventDurationMinutes(makeEventDurationMinutes()),
    ).toBe(90);
    expect(eventDurationMinutes(makeEventDurationMinutes2())).toBe(90);
    // Un evento no cruza la medianoche y el fin debe ser posterior.
    expect(eventDurationMinutes(makeEventDurationMinutes3())).toBeNull();
    expect(eventDurationMinutes(makeEventDurationMinutes4())).toBeNull();
    expect(eventDurationMinutes(makeEventDurationMinutes5())).toBeNull();
  });

  it('formatea horas y minutos sin ceros de relleno', () => {
    expect(formatEventDuration(sampleData.formatEventDurationValue)).toBe('1 h 30 min');
    expect(formatEventDuration(sampleData.formatEventDurationValue2)).toBe('1 h');
    expect(formatEventDuration(sampleData.formatEventDurationValue3)).toBe('45 min');
    expect(formatEventDuration(sampleData.formatEventDurationValue4)).toBe('2 h');
    expect(formatEventDuration(sampleData.zero)).toBe('');
    expect(formatEventDuration(null)).toBe('');
    expect(formatEventDuration(-30)).toBe('');
  });

  it('etiqueta el evento con su duración', () => {
    expect(eventDurationLabel(makeEventDurationLabel())).toBe(
      '1 h 30 min',
    );
    expect(eventDurationLabel(makeEventDurationLabel2())).toBe('');
  });
});
