import { ApiError } from '../../../src/api/client';

export function limitError(
  details: unknown,
  code = 'PLAN_LIMIT_REACHED',
  message = 'Tu plan permite como máximo 1 cancha.',
) {
  return new ApiError(409, { status: 409, code, message, details });
}

export const makeLimitError = () => ({
  limit: 'spaces',
  planId: 'free',
  max: 1,
  current: 1,
});

export const makeLimitError2 = () => ({
  limit: 'establishments',
  planId: 'free',
  max: 1,
  current: 1,
});

export const makeForbiddenError = () => ({ status: 403, code: 'FORBIDDEN' as const, message: 'x' });

export const makeLimitError3 = () => ({ limit: 'spaces' });

export const makeLimitError4 = () => ({ limit: 'otro', max: 1 });
