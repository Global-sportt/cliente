import { ApiError, requestForCurrentSession } from './client';
import type { PermissionScope } from './permissions';

/**
 * Capacidades del plan activo de una sede.
 *
 * Contrato de `GET /establishments/:establishmentId/capabilities` (ADR-008).
 * `permissions` y `capabilities` viajan en listas distintas: los permisos son
 * del usuario y las capacidades del contrato de la sede. El cliente nunca las
 * suma; una capacidad ausente apaga la acción y la API sigue siendo la
 * autoridad (responde `403 CAPABILITY_DENIED`).
 */
export const CAPABILITY_CODES = [
  'eventos.gestionar',
  'noticias.crear',
  'convocatorias.lanzar',
] as const;

export type CapabilityCode = (typeof CAPABILITY_CODES)[number];

export interface CapabilityPlan {
  id: string;
  name: string;
}

export interface CapabilityContext {
  establishmentId: string;
  plan: CapabilityPlan | null;
  permissions: Record<string, PermissionScope>;
  capabilities: string[];
}

const VALID_SCOPES: ReadonlySet<string> = new Set([
  'own',
  'establishment',
  'platform',
]);

const KNOWN_CAPABILITIES: ReadonlySet<string> = new Set(CAPABILITY_CODES);

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

function normalizePermissions(value: unknown): Record<string, PermissionScope> {
  if (!value || typeof value !== 'object') return {};
  const permissions: Record<string, PermissionScope> = {};
  for (const [code, scope] of Object.entries(value as Record<string, unknown>)) {
    if (typeof scope === 'string' && VALID_SCOPES.has(scope)) {
      permissions[code] = scope as PermissionScope;
    }
  }
  return permissions;
}

/**
 * Normaliza la proyección. Una capacidad desconocida se conserva como texto
 * para no romper cuando la API estrene una clave, pero solo las del catálogo
 * del cliente se evalúan con `hasCapability`.
 */
export function normalizeCapabilityContext(
  data: Partial<CapabilityContext> | null | undefined,
): CapabilityContext {
  if (
    !data ||
    typeof data !== 'object' ||
    typeof data.establishmentId !== 'string' ||
    !Array.isArray(data.capabilities)
  ) {
    throw contractError(
      'CAPABILITIES_CONTRACT_INVALID',
      'La API devolvió un contrato de capacidades inválido.',
    );
  }

  const plan =
    data.plan && typeof data.plan.id === 'string' && typeof data.plan.name === 'string'
      ? { id: data.plan.id, name: data.plan.name }
      : null;

  const capabilities = Array.from(
    new Set(data.capabilities.filter((code): code is string => typeof code === 'string')),
  );

  return {
    establishmentId: data.establishmentId,
    plan,
    permissions: normalizePermissions(data.permissions),
    capabilities,
  };
}

export function hasCapability(
  context: CapabilityContext | null | undefined,
  code: CapabilityCode,
): boolean {
  return Boolean(context?.capabilities.includes(code));
}

export function isKnownCapability(value: string): value is CapabilityCode {
  return KNOWN_CAPABILITIES.has(value);
}

export const capabilityKeys = {
  forEstablishment: (establishmentId?: string | null) =>
    ['establishment', establishmentId ?? null, 'capabilities'] as const,
};

export async function fetchCapabilities(
  establishmentId: string,
): Promise<CapabilityContext> {
  const context = normalizeCapabilityContext(
    await requestForCurrentSession<CapabilityContext>(
      `/establishments/${encodeURIComponent(establishmentId)}/capabilities`,
      { clearSessionOnStatus: [401] },
    ),
  );

  if (context.establishmentId !== establishmentId) {
    throw contractError(
      'CAPABILITIES_VENUE_MISMATCH',
      'La API devolvió capacidades de otra sede.',
    );
  }

  return context;
}
