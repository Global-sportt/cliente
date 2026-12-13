import { requestForCurrentSession } from './client';
import type { MembershipStatus } from './establishments';
import type { EstablishmentMembership } from './venue';

/**
 * Escrituras del recurso `establishments/:id/memberships`.
 *
 * La lectura (`fetchMemberships`) y el tipo de fila viven en `venue.ts` porque
 * el panel ya las usaba para mapear responsables de cierres y reservas.
 * Reglas de la API que la UI refleja, nunca sustituye:
 * - `POST`/`PATCH` exigen `membership:manage`.
 * - Un dueño solo puede asignar el grupo `staff`; `owner` es de plataforma.
 * - La sede debe conservar al menos un dueño activo.
 * - Un dueño no puede reactivar una membresía de dueño.
 */
export type AssignableGroupSlug = 'staff' | 'owner';

export const ASSIGNABLE_GROUP_LABEL: Record<AssignableGroupSlug, string> = {
  owner: 'Dueño',
  staff: 'Administrador',
};

export interface AddMembershipInput {
  userId: string;
  groupSlug: AssignableGroupSlug;
}

export interface UpdateMembershipInput {
  status?: MembershipStatus;
  groupSlug?: AssignableGroupSlug;
}

function membershipsPath(establishmentId: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}/memberships`;
}

export function addMembership(
  establishmentId: string,
  input: AddMembershipInput,
): Promise<EstablishmentMembership> {
  return requestForCurrentSession<EstablishmentMembership>(membershipsPath(establishmentId), {
    method: 'POST',
    data: input,
  });
}

export function updateMembership(
  establishmentId: string,
  membershipId: string,
  input: UpdateMembershipInput,
): Promise<EstablishmentMembership> {
  return requestForCurrentSession<EstablishmentMembership>(
    `${membershipsPath(establishmentId)}/${encodeURIComponent(membershipId)}`,
    { method: 'PATCH', data: input },
  );
}

/** Baja definitiva (soft delete → `removed`). La baja operativa usa `PATCH status`. */
export function removeMembership(
  establishmentId: string,
  membershipId: string,
): Promise<EstablishmentMembership> {
  return requestForCurrentSession<EstablishmentMembership>(
    `${membershipsPath(establishmentId)}/${encodeURIComponent(membershipId)}`,
    { method: 'DELETE' },
  );
}
