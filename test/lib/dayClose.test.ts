import {
  makeDayHasOpenShiftsError,
  makeDayAlreadyClosedError,
  makePermissionDeniedError,
  makeCanOverrideOpenShifts,
  makeCanOverrideOpenShifts2,
  makeAttempted,
  makeOpenShiftsConflictTarget,
  makeOpenShiftsConflictTarget2,
  makeInternalError,
} from './mocks/dayClose.mock';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import {
  OPEN_SHIFTS_CONFLICT_COPY,
  canOverrideOpenShifts,
  isOpenShiftsConflict,
  openShiftsConflictTarget,
} from '../../src/lib/dayClose';

describe('cierre del día con turnos abiertos', () => {
  it('reconoce el 409 DAY_HAS_OPEN_SHIFTS de la API', () => {
    expect(
      isOpenShiftsConflict(
        new ApiError(409, makeDayHasOpenShiftsError()),
      ),
    ).toBe(true);
  });

  it('no confunde otros 409 con turnos abiertos', () => {
    expect(
      isOpenShiftsConflict(
        new ApiError(409, makeDayAlreadyClosedError()),
      ),
    ).toBe(false);
    expect(
      isOpenShiftsConflict(
        new ApiError(403, makePermissionDeniedError()),
      ),
    ).toBe(false);
    expect(isOpenShiftsConflict(new Error('boom'))).toBe(false);
    expect(isOpenShiftsConflict(null)).toBe(false);
  });

  it('solo el dueño (establishment:update) puede forzar el cierre', () => {
    expect(canOverrideOpenShifts(makeCanOverrideOpenShifts())).toBe(true);
    expect(canOverrideOpenShifts(makeCanOverrideOpenShifts2())).toBe(false);
  });

  it('explica que hace falta cerrar los turnos o ser dueño', () => {
    expect(OPEN_SHIFTS_CONFLICT_COPY).toContain('turnos abiertos');
    expect(OPEN_SHIFTS_CONFLICT_COPY).toContain('dueño');
  });

  it('ata el override a la sede y la fecha que produjeron el 409', () => {
    const conflict = new ApiError(409, makeDayHasOpenShiftsError());
    const attempted = makeAttempted();

    // Misma jornada: se ofrece cerrar esa misma.
    expect(openShiftsConflictTarget(conflict, attempted, { ...attempted })).toEqual(
      attempted,
    );
    // Cambió la sede en vuelo: el 409 describía otra sede.
    expect(
      openShiftsConflictTarget(conflict, attempted, makeOpenShiftsConflictTarget()),
    ).toBeNull();
    // Cambió la fecha en vuelo: el 409 describía otro día.
    expect(
      openShiftsConflictTarget(conflict, attempted, makeOpenShiftsConflictTarget2()),
    ).toBeNull();
    // Sin jornada actual no hay a qué atar el override.
    expect(openShiftsConflictTarget(conflict, attempted, null)).toBeNull();
    // Sin la petición que falló no se inventa un destino.
    expect(openShiftsConflictTarget(conflict, undefined, attempted)).toBeNull();
    // Otro error no es un conflicto de turnos abiertos.
    expect(
      openShiftsConflictTarget(new ApiError(500, makeInternalError()), attempted, attempted),
    ).toBeNull();
  });
});
