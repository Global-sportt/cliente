import {
  limitError,
  makeLimitError,
  makeLimitError2,
  makeForbiddenError,
  makeLimitError3,
  makeLimitError4,
} from './mocks/planLimit.mock';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import { planLimitMessage, planLimitProblem } from '../../src/lib/planLimit';

describe('planLimit', () => {
  it('lee el límite de canchas del contrato de la API', () => {
    const error = limitError(makeLimitError());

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
    const error = limitError(makeLimitError2());

    expect(planLimitMessage(error)).toMatch(/plan gratuito/);
  });

  it('ignora errores que no son de límite de plan o sin detalles válidos', () => {
    expect(planLimitProblem(new ApiError(403, makeForbiddenError()))).toBeNull();
    expect(planLimitProblem(limitError(makeLimitError3()))).toBeNull();
    expect(planLimitProblem(limitError(makeLimitError4()))).toBeNull();
    expect(planLimitProblem(new Error('x'))).toBeNull();
    expect(planLimitMessage(new Error('x'))).toBeNull();
  });
});
