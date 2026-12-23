import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { planLimitMessage, planLimitProblem } from './planLimit';

function limitError(
  details: unknown,
  code = 'PLAN_LIMIT_REACHED',
  message = 'Tu plan permite como máximo 1 cancha.',
) {
  return new ApiError(409, { status: 409, code, message, details });
}

describe('planLimit', () => {
  it('lee el límite de canchas del contrato de la API', () => {
    const error = limitError({
      limit: 'spaces',
      planId: 'free',
      max: 1,
      current: 1,
    });

    expect(planLimitProblem(error)).toEqual({
      resource: 'spaces',
      max: 1,
      current: 1,
      planId: 'free',
    });
    expect(planLimitMessage(error)).toBe(
      'Tu plan permite como máximo 1 cancha. Mejora tu plan para agregar más.',
    );
  });

  it('explica el límite de establecimientos por cuenta', () => {
    const error = limitError({
      limit: 'establishments',
      planId: 'free',
      max: 1,
      current: 1,
    });

    expect(planLimitMessage(error)).toMatch(/plan gratuito/);
  });

  it('ignora errores que no son de límite de plan o sin detalles válidos', () => {
    expect(planLimitProblem(new ApiError(403, { status: 403, code: 'FORBIDDEN', message: 'x' }))).toBeNull();
    expect(planLimitProblem(limitError({ limit: 'spaces' }))).toBeNull();
    expect(planLimitProblem(limitError({ limit: 'otro', max: 1 }))).toBeNull();
    expect(planLimitProblem(new Error('x'))).toBeNull();
    expect(planLimitMessage(new Error('x'))).toBeNull();
  });
});
