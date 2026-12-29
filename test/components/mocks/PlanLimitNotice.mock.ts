import { ApiError } from '../../../src/api/client';

export function limitError(limit: 'spaces' | 'establishments') {
  return new ApiError(409, {
    status: 409,
    code: 'PLAN_LIMIT_REACHED',
    message: 'límite',
    details: { limit, planId: 'free', max: 1, current: 1 },
  });
}

export const makeSpaceSlugConflictError = () => ({
  status: 409,
  code: 'SPACE_SLUG_CONFLICT' as const,
  message: 'slug repetido',
});

export const sampleData = {
  spaces: 'spaces',
} as const;
