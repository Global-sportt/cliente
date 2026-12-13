import { describe, expect, it } from 'vitest';
import type { OperatingHour } from '../api/establishments';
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
} from './courtSchedule';

const hour = (
  dayOfWeek: number,
  opensAtMinutes: number,
  closesAtMinutes: number,
): OperatingHour => ({ dayOfWeek, opensAtMinutes, closesAtMinutes });

describe('reloj de la grilla', () => {
  it('interpreta HH:MM y el cierre 24:00', () => {
    expect(parseClock('08:30')).toBe(510);
    expect(parseClock('24:00')).toBe(1440);
    expect(parseClock('25:00')).toBeNull();
    expect(parseClock('8:30')).toBeNull();
    expect(parseClock('')).toBeNull();
  });

  it('formatea minutos de vuelta a HH:MM', () => {
    expect(formatClockMinutes(510)).toBe('08:30');
    expect(formatClockMinutes(1440)).toBe('24:00');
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
    const week = weekFromHours([hour(1, 480, 1320), hour(0, 600, 720)]);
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
        ? { ...day, opensAt: '20:00', closesAt: '08:00' }
        : { ...day, enabled: false },
    );
    const { errors, hours } = buildOperatingHours(week);
    expect(hours).toEqual([]);
    expect(errors['day-2']).toContain('posterior a la apertura');
  });

  it('compara la grilla guardada con la editada sin importar el orden', () => {
    const week = weekFromHours([hour(1, 480, 1320), hour(2, 480, 1320)]);
    expect(weekSignature(week)).toBe(
      hoursSignature([hour(2, 480, 1320), hour(1, 480, 1320)]),
    );
    expect(weekSignature(week)).not.toBe(hoursSignature([]));
  });

  it('no toca las ventanas de los días que el dueño no editó', () => {
    const previous = [
      hour(1, 480, 720),
      hour(1, 840, 1200),
      hour(2, 480, 1320),
    ];
    const week = weekFromHours(previous);

    const plan = planOperatingHours(week, previous);

    expect(plan.changed).toBe(false);
    expect(plan.errors).toEqual({});
    expect(plan.hours).toEqual(previous);
  });

  it('reemplaza solo la primera ventana del día editado', () => {
    const previous = [
      hour(1, 480, 720),
      hour(1, 840, 1200),
      hour(2, 480, 1320),
    ];
    const week = weekFromHours(previous).map((day) =>
      day.dayOfWeek === 2 ? { ...day, opensAt: '09:00' } : day,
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
    const previous = [hour(1, 480, 720), hour(1, 840, 1200), hour(2, 480, 1320)];
    const week = weekFromHours(previous).map((day) =>
      day.dayOfWeek === 1 ? { ...day, enabled: false } : day,
    );

    const plan = planOperatingHours(week, previous);

    expect(plan.changed).toBe(true);
    expect(plan.hours).toEqual([hour(2, 480, 1320)]);
  });

  it('conserva una ventana que llega fuera de la grilla visible', () => {
    const plan = planOperatingHours(defaultCourtWeek(), [hour(7 as number, 480, 720)]);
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
      planOperatingHours(emptyWeek, [], { allowEmptyWeek: true }),
    ).toMatchObject({ errors: {}, hours: [], changed: false });
  });
});

describe('foto de la cancha', () => {
  it('deja la imagen predeterminada con el campo vacío', () => {
    expect(parseImageChoice('   ')).toEqual({
      error: null,
      choice: { kind: 'default' },
    });
  });

  it('acepta una URL http(s) o una ruta absoluta', () => {
    expect(parseImageChoice('https://cdn.test/cancha.jpg')).toEqual({
      error: null,
      choice: { kind: 'custom', url: 'https://cdn.test/cancha.jpg' },
    });
    expect(parseImageChoice('/static/cancha.jpg')).toMatchObject({
      error: null,
      choice: { kind: 'custom', url: '/static/cancha.jpg' },
    });
  });

  it('rechaza esquemas desconocidos y valores demasiado largos', () => {
    expect(parseImageChoice('ftp://cdn.test/cancha.jpg').error).toBeTruthy();
    expect(parseImageChoice(`https://cdn.test/${'a'.repeat(500)}`).error).toContain(
      '500',
    );
  });
});
