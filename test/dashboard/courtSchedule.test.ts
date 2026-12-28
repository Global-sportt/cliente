import {
  sampleData,
  hour,
  makeWeekFromHours,
  mockOpensAt,
  mockClosesAt,
  makeWeekFromHours2,
  makePrevious,
  mockOpensAt2,
  makePrevious2,
  makePlanOperatingHours,
  mockParseImageChoice,
  makeLongInput,
} from './mocks/courtSchedule.mock';
import { describe, expect, it } from 'vitest';

import {
  buildOperatingHours,
  defaultCourtWeek,
  formatClockMinutes,
  hoursSignature,
  parseClock,
  parseImageChoice,
  planOperatingHours,
  weekFromHours,
  weekSignature,
} from '../../src/dashboard/courtSchedule';

describe('reloj de la grilla', () => {
  it('interpreta HH:MM y el cierre 24:00', () => {
    expect(parseClock(sampleData.time)).toBe(510);
    expect(parseClock(sampleData.time2)).toBe(1440);
    expect(parseClock(sampleData.time3)).toBeNull();
    expect(parseClock(sampleData.time4)).toBeNull();
    expect(parseClock(sampleData.emptyText)).toBeNull();
  });

  it('formatea minutos de vuelta a HH:MM', () => {
    expect(formatClockMinutes(sampleData.formatClockMinutesValue)).toBe('08:30');
    expect(formatClockMinutes(sampleData.formatClockMinutesValue2)).toBe('24:00');
    expect(formatClockMinutes(-1)).toBe('');
  });
});

describe('grilla semanal', () => {
  it('arranca de lunes a sábado y descansa el domingo', () => {
    const week = defaultCourtWeek();
    expect(week.map((day) => day.dayOfWeek)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(week.filter((day) => day.enabled)).toHaveLength(6);
    expect(week[week.length - 1]).toMatchObject({ dayOfWeek: 0, enabled: false });
  });

  it('reconstruye la primera franja de cada día y marca los vacíos', () => {
    const week = weekFromHours(makeWeekFromHours());
    const wednesday = week.find((day) => day.dayOfWeek === 3);
    expect(wednesday).toMatchObject({ enabled: false, opensAt: '08:00' });
    expect(week.find((day) => day.dayOfWeek === 1)).toMatchObject({
      enabled: true,
      opensAt: '08:00',
      closesAt: '22:00',
    });
  });

  it('exige al menos un día activo', () => {
    const week = defaultCourtWeek().map((day) => ({ ...day, enabled: false }));
    const { errors, hours } = buildOperatingHours(week);
    expect(hours).toEqual([]);
    expect(errors.week).toContain('Activa al menos un día');
  });

  it('rechaza un cierre anterior o igual a la apertura', () => {
    const week = defaultCourtWeek().map((day) =>
      day.dayOfWeek === 2
        ? { ...day, opensAt: mockOpensAt, closesAt: mockClosesAt }
        : { ...day, enabled: false },
    );
    const { errors, hours } = buildOperatingHours(week);
    expect(hours).toEqual([]);
    expect(errors['day-2']).toContain('posterior a la apertura');
  });

  it('compara la grilla guardada con la editada sin importar el orden', () => {
    const week = weekFromHours(makeWeekFromHours2());
    expect(weekSignature(week)).toBe(
      hoursSignature([hour(2, 480, 1320), hour(1, 480, 1320)]),
    );
    expect(weekSignature(week)).not.toBe(hoursSignature([]));
  });

  it('no toca las ventanas de los días que el dueño no editó', () => {
    const previous = makePrevious();
    const week = weekFromHours(previous);

    const plan = planOperatingHours(week, previous);

    expect(plan.changed).toBe(false);
    expect(plan.errors).toEqual({});
    expect(plan.hours).toEqual(previous);
  });

  it('reemplaza solo la primera ventana del día editado', () => {
    const previous = makePrevious();
    const week = weekFromHours(previous).map((day) =>
      day.dayOfWeek === 2 ? { ...day, opensAt: mockOpensAt2 } : day,
    );

    const plan = planOperatingHours(week, previous);

    expect(plan.changed).toBe(true);
    expect(plan.hours).toEqual([
      hour(1, 480, 720),
      hour(1, 840, 1200),
      hour(2, 540, 1320),
    ]);
  });

  it('apagar un día quita todas sus ventanas', () => {
    const previous = makePrevious2();
    const week = weekFromHours(previous).map((day) =>
      day.dayOfWeek === 1 ? { ...day, enabled: false } : day,
    );

    const plan = planOperatingHours(week, previous);

    expect(plan.changed).toBe(true);
    expect(plan.hours).toEqual([hour(2, 480, 1320)]);
  });

  it('conserva una ventana que llega fuera de la grilla visible', () => {
    const plan = planOperatingHours(defaultCourtWeek(), [hour(7 as number, sampleData.hourValue, sampleData.hourValue2)]);
    expect(plan.hours).toContainEqual(hour(7, 480, 720));
  });

  it('deja editar una cancha existente que no tiene horarios', () => {
    const emptyWeek = weekFromHours([]);
    expect(planOperatingHours(emptyWeek, []).errors.week).toContain(
      'Activa al menos un día',
    );
    // Editando una cancha que ya venía sin grilla, el resto de campos se puede
    // guardar sin inventarle horarios.
    expect(
      planOperatingHours(emptyWeek, [], makePlanOperatingHours()),
    ).toMatchObject({ errors: {}, hours: [], changed: false });
  });
});

describe('foto de la cancha', () => {
  it('deja la imagen predeterminada con el campo vacío', () => {
    expect(parseImageChoice(sampleData.spaces)).toEqual({
      error: null,
      choice: { kind: 'default' },
    });
  });

  it('acepta una URL http(s) o una ruta absoluta', () => {
    expect(parseImageChoice(mockParseImageChoice)).toEqual({
      error: null,
      choice: { kind: 'custom', url: 'https://cdn.test/cancha.jpg' },
    });
    expect(parseImageChoice(sampleData.staticCanchaJpgRoute)).toMatchObject({
      error: null,
      choice: { kind: 'custom', url: '/static/cancha.jpg' },
    });
  });

  it('rechaza esquemas desconocidos y valores demasiado largos', () => {
    expect(parseImageChoice(sampleData.ftpCdnTestCanchaJpg).error).toBeTruthy();
    expect(parseImageChoice(`https://cdn.test/${makeLongInput()}`).error).toContain(
      '500',
    );
  });
});
