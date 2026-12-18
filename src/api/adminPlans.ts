import { ApiError, requestForCurrentSession } from './client';

/**
 * Catálogo de planes del Maestro (`plan:manage`).
 *
 * El alta no publica precio: el catálogo comercial de suscripciones sigue
 * siendo la autoridad de importes. Aquí se crea la identidad del plan y sus
 * beneficios (capacidad + texto visible).
 */

export interface AdminPlanBenefit {
  capability: string;
  label: string;
}

export interface AdminPlan {
  id: string;
  name: string;
  benefits: AdminPlanBenefit[];
}

export interface AdminPlanCapability {
  code: string;
  name: string;
  description: string;
}

export interface CreateAdminPlanInput {
  name: string;
  benefits: AdminPlanBenefit[];
}

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function normalizeBenefits(raw: unknown): AdminPlanBenefit[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item) => {
    if (!isRecord(item)) return [];
    const capability = readString(item.capability);
    const label = readString(item.label);
    return capability && label ? [{ capability, label }] : [];
  });
}

function normalizePlan(raw: unknown): AdminPlan | null {
  if (!isRecord(raw)) return null;
  const id = readString(raw.id);
  const name = readString(raw.name);
  if (!id || !name) return null;
  return { id, name, benefits: normalizeBenefits(raw.benefits) };
}

function normalizeCapability(raw: unknown): AdminPlanCapability | null {
  if (!isRecord(raw)) return null;
  const code = readString(raw.code);
  const name = readString(raw.name);
  const description = readString(raw.description);
  if (!code || !name || !description) return null;
  return { code, name, description };
}

export const adminPlanKeys = {
  list: () => ['admin', 'plans'] as const,
  detail: (planId?: string | null) => ['admin', 'plans', planId ?? null] as const,
  capabilities: () => ['admin', 'plans', 'capabilities'] as const,
};

export async function fetchAdminPlans(): Promise<AdminPlan[]> {
  const data = await requestForCurrentSession<unknown>('/admin/plans');
  if (!Array.isArray(data)) {
    throw contractError(
      'ADMIN_PLAN_LIST_CONTRACT_INVALID',
      'La API devolvió un listado de planes inválido.',
    );
  }
  return data.map(normalizePlan).filter((item): item is AdminPlan => item !== null);
}

export async function fetchAdminPlan(planId: string): Promise<AdminPlan> {
  const data = await requestForCurrentSession<unknown>(
    `/admin/plans/${encodeURIComponent(planId)}`,
  );
  const plan = normalizePlan(data);
  if (!plan) {
    throw contractError(
      'ADMIN_PLAN_DETAIL_CONTRACT_INVALID',
      'La API devolvió un detalle de plan inválido.',
    );
  }
  return plan;
}

export async function fetchAdminPlanCapabilities(): Promise<AdminPlanCapability[]> {
  const data = await requestForCurrentSession<unknown>('/admin/plans/capabilities');
  if (!Array.isArray(data)) {
    throw contractError(
      'ADMIN_PLAN_CAPABILITIES_CONTRACT_INVALID',
      'La API devolvió un catálogo de capacidades inválido.',
    );
  }
  return data
    .map(normalizeCapability)
    .filter((item): item is AdminPlanCapability => item !== null);
}

export async function createAdminPlan(input: CreateAdminPlanInput): Promise<AdminPlan> {
  const data = await requestForCurrentSession<unknown>('/admin/plans', {
    method: 'POST',
    data: {
      name: input.name,
      benefits: input.benefits,
    },
  });
  const plan = normalizePlan(data);
  if (!plan) {
    throw contractError(
      'ADMIN_PLAN_CREATE_CONTRACT_INVALID',
      'La API devolvió un plan creado inválido.',
    );
  }
  return plan;
}
