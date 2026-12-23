import { ApiError } from '../api/client';

/**
 * Contrato de los bloqueos por plan (`409 PLAN_LIMIT_REACHED`).
 *
 * La API envía `details: { limit, planId, max, current }`; aquí se normaliza
 * para que cualquier pantalla muestre el límite y el CTA de mejora sin
 * duplicar el parseo.
 */

export type PlanLimitResource = 'spaces' | 'establishments';

export interface PlanLimitProblem {
  resource: PlanLimitResource;
  max: number;
  current: number;
  planId: string | null;
}

function readDetails(details: unknown): Record<string, unknown> | null {
  return details && typeof details === 'object'
    ? (details as Record<string, unknown>)
    : null;
}

export function planLimitProblem(error: unknown): PlanLimitProblem | null {
  if (!(error instanceof ApiError) || error.code !== 'PLAN_LIMIT_REACHED') {
    return null;
  }
  const details = readDetails(error.problem.details);
  const limit = details?.limit;
  if (limit !== 'spaces' && limit !== 'establishments') return null;
  const max = typeof details?.max === 'number' ? details.max : null;
  const current = typeof details?.current === 'number' ? details.current : 0;
  if (max === null) return null;
  return {
    resource: limit,
    max,
    current,
    planId: typeof details?.planId === 'string' ? details.planId : null,
  };
}

export function planLimitMessage(error: unknown): string | null {
  const problem = planLimitProblem(error);
  if (!problem) return null;
  if (problem.resource === 'spaces') {
    return `Tu plan permite como máximo ${problem.max} ${
      problem.max === 1 ? 'cancha' : 'canchas'
    }. Mejora tu plan para agregar más.`;
  }
  return 'Tu cuenta ya tiene un establecimiento en el plan gratuito. Mejora tu plan para crear más sedes.';
}
