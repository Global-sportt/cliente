import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import {
  OPEN_SHIFTS_CONFLICT_COPY,
  canOverrideOpenShifts,
  isOpenShiftsConflict,
  openShiftsConflictTarget,
} from './dayClose';

describe('cierre del día con turnos abiertos', () => {
  it('reconoce el 409 DAY_HAS_OPEN_SHIFTS de la API', () => {
    expect(
      isOpenShiftsConflict(
        new ApiError(409, {
          status: 409,
          code: 'DAY_HAS_OPEN_SHIFTS',
          message: 'Hay turnos abiertos.',
        }),
      ),
    ).toBe(true);
  });

  it('no confunde otros 409 con turnos abiertos', () => {
    expect(
      isOpenShiftsConflict(
        new ApiError(409, {
          status: 409,
          code: 'DAY_ALREADY_CLOSED',
          message: 'El día ya está cerrado.',
        }),
      ),
    ).toBe(false);
    expect(
      isOpenShiftsConflict(
        new ApiError(403, {
          status: 403,
          code: 'PERMISSION_DENIED',
          message: 'Sin permiso.',
        }),
      ),
    ).toBe(false);
    expect(isOpenShiftsConflict(new Error('boom'))).toBe(false);
    expect(isOpenShiftsConflict(null)).toBe(false);
  });

  it('solo el dueño (establishment:update) puede forzar el cierre', () => {
    expect(canOverrideOpenShifts({ hasUpdatePermission: true })).toBe(true);
    expect(canOverrideOpenShifts({ hasUpdatePermission: false })).toBe(false);
  });

  it('explica que hace falta cerrar los turnos o ser dueño', () => {
    expect(OPEN_SHIFTS_CONFLICT_COPY).toContain('turnos abiertos');
    expect(OPEN_SHIFTS_CONFLICT_COPY).toContain('dueño');
  });

  it('ata el override a la sede y la fecha que produjeron el 409', () => {
    const conflict = new ApiError(409, {
      status: 409,
      code: 'DAY_HAS_OPEN_SHIFTS',
      message: 'Hay turnos abiertos.',
    });
    const attempted = { establishmentId: 'est-1', date: '2026-12-05' };

    // Misma jornada: se ofrece cerrar esa misma.
    expect(openShiftsConflictTarget(conflict, attempted, { ...attempted })).toEqual(
      attempted,
    );
    // Cambió la sede en vuelo: el 409 describía otra sede.
    expect(
      openShiftsConflictTarget(conflict, attempted, {
        establishmentId: 'est-2',
        date: '2026-12-05',
      }),
    ).toBeNull();
    // Cambió la fecha en vuelo: el 409 describía otro día.
    expect(
      openShiftsConflictTarget(conflict, attempted, {
        establishmentId: 'est-1',
        date: '2026-12-06',
      }),
    ).toBeNull();
    // Sin jornada actual no hay a qué atar el override.
    expect(openShiftsConflictTarget(conflict, attempted, null)).toBeNull();
    // Sin la petición que falló no se inventa un destino.
    expect(openShiftsConflictTarget(conflict, undefined, attempted)).toBeNull();
    // Otro error no es un conflicto de turnos abiertos.
    expect(
      openShiftsConflictTarget(new ApiError(500, {
        status: 500,
        code: 'INTERNAL',
        message: 'boom',
      }), attempted, attempted),
    ).toBeNull();
  });
});
