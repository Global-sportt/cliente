import type {
  EstablishmentDetail,
  EstablishmentLifecycleStatus,
} from '../api/establishments';
import type { EstablishmentMembership } from '../api/venue';

/**
 * Presentación de «Mis establecimientos» del Maestro.
 *
 * La API es la autoridad del ciclo de vida: `PATCH /admin/establishments/:id/status`
 * solo acepta `active <-> suspended`; `pending` es un estado de aprovisionamiento
 * que esta vista no toca. Aquí solo se decide qué etiqueta y qué acción ofrecer,
 * y cómo resumir ubicación y propietario.
 */

export type MasterVenueStatus = 'active' | 'suspended' | 'pending';

export interface LifecycleToggle {
  label: 'Activar' | 'Desactivar';
  next: EstablishmentLifecycleStatus;
}

export const MASTER_VENUE_STATUS_LABEL: Record<MasterVenueStatus, string> = {
  active: 'Activo',
  suspended: 'Suspendido',
  pending: 'Pendiente',
};

/** Cualquier estado fuera del ciclo de vida se presenta como pendiente. */
export function masterVenueStatus(status: string): MasterVenueStatus {
  return status === 'active' || status === 'suspended' ? status : 'pending';
}

/** Acción de la API para el estado actual; `null` si no hay transición válida. */
export function lifecycleToggle(status: string): LifecycleToggle | null {
  if (status === 'active') return { label: 'Desactivar', next: 'suspended' };
  if (status === 'suspended') return { label: 'Activar', next: 'active' };
  return null;
}

/**
 * Dirección y ciudad sin repetir la ciudad cuando ya es uno de los componentes
 * de la dirección (separados por comas). Se compara el componente completo para
 * no confundir «Calle Calixto 10» con la ciudad «Cali».
 */
export function venueLocation(
  venue: Pick<EstablishmentDetail, 'address' | 'city'>,
): string | null {
  const address = venue.address?.trim() ?? '';
  const city = venue.city?.trim() ?? '';
  if (!address) return city || null;
  if (!city) return address;
  const parts = address
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return city;
  const normalizedCity = city.toLocaleLowerCase();
  const hasCity = parts.some(
    (part) => part.toLocaleLowerCase() === normalizedCity,
  );
  return hasCity ? parts.join(', ') : `${parts.join(', ')}, ${city}`;
}

export interface VenueOwner {
  name: string;
  email: string;
}

/** Propietarios activos de la sede: membresía activa con grupo `owner`. */
export function activeVenueOwners(
  memberships: readonly EstablishmentMembership[],
): VenueOwner[] {
  return memberships
    .filter(
      (membership) =>
        membership.status === 'active' &&
        membership.groups.some((group) => group.slug === 'owner'),
    )
    .map((membership) => ({
      name:
        membership.user?.displayName?.trim() ||
        membership.user?.email ||
        'Propietario sin nombre',
      email: membership.user?.email ?? '',
    }));
}

/** Nombres de propietario listos para mostrar; `null` si no hay ninguno activo. */
export function ownerNames(owners: readonly VenueOwner[]): string | null {
  return owners.length > 0 ? owners.map((owner) => owner.name).join(', ') : null;
}
