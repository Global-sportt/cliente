import { ApiError, request } from './client';

/**
 * Capacidades de plan que una ruta o una acción del portal puede declarar.
 *
 * No son permisos de usuario: el grupo responde *quién* puede operar y el plan
 * responde *qué* tiene contratado la sede. Las claves son las mismas que usa
 * `@RequiresCapability` en la API (`src/common/plans/capabilities.ts`); en el
 * front nunca se compara un nombre de plan.
 */
export const CAPABILITY_CODES = [
  'eventos.gestionar',
  'noticias.crear',
  'convocatorias.lanzar',
] as const;

export type CapabilityCode = (typeof CAPABILITY_CODES)[number];

const VALID_CAPABILITIES: ReadonlySet<string> = new Set(CAPABILITY_CODES);

/** Respuesta de `GET /establishments/:establishmentId/capabilities`. */
export interface CapabilitiesSnapshot {
  establishmentId: string;
  plan: { id: string; name: string };
  capabilities: CapabilityCode[];
}

export const capabilityKeys = {
  forEstablishment: (establishmentId?: string) =>
    ['establishments', establishmentId ?? null, 'capabilities'] as const,
};

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

function normalize(
  data: CapabilitiesSnapshot,
  establishmentId: string,
): CapabilitiesSnapshot {
  if (
    !data ||
    typeof data !== 'object' ||
    typeof data.establishmentId !== 'string' ||
    !data.plan ||
    typeof data.plan.id !== 'string' ||
    !Array.isArray(data.capabilities)
  ) {
    throw contractError(
      'CAPABILITIES_CONTRACT_INVALID',
      'La API devolvió un contrato de capacidades inválido.',
    );
  }

  if (data.establishmentId !== establishmentId) {
    throw contractError(
      'CAPABILITIES_VENUE_MISMATCH',
      'La API devolvió capacidades de otra sede.',
    );
  }

  return {
    establishmentId: data.establishmentId,
    plan: { id: data.plan.id, name: data.plan.name },
    // Una clave desconocida se ignora: la API puede publicar capacidades
    // nuevas antes de que el portal sepa evaluarlas.
    capabilities: [...new Set(data.capabilities)].filter(
      (code): code is CapabilityCode =>
        typeof code === 'string' && VALID_CAPABILITIES.has(code),
    ),
  };
}

/**
 * `GET /establishments/:establishmentId/capabilities` con el cliente de la
 * sesión. La API exige `establishment:read` y responde 403 sin membresía activa.
 */
export async function fetchCapabilities(
  establishmentId: string,
): Promise<CapabilitiesSnapshot> {
  return normalize(
    await request<CapabilitiesSnapshot>(
      `/establishments/${encodeURIComponent(establishmentId)}/capabilities`,
      { clearSessionOnStatus: [401] },
    ),
    establishmentId,
  );
}
