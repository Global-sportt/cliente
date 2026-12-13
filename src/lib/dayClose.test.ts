import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import {
  OPEN_SHIFTS_CONFLICT_COPY,
  canOverrideOpenShifts,
  isOpenShiftsConflict,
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
});
