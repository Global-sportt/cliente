import type { EstablishmentDetail } from '../../../../src/api/establishments';
import type { EstablishmentMembership } from '../../../../src/api/venue';

export const baseVenue: EstablishmentDetail = {
  id: 'e1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  address: 'Calle 10 # 20-30',
  city: 'Barranquilla',
  description: 'Canchas sintéticas con cubierta.',
  createdAt: '2026-01-01T00:00:00Z',
};

export const suspendedVenue: EstablishmentDetail = {
  ...baseVenue,
  id: 'e2',
  name: 'Sede Sur',
  slug: 'sede-sur',
  status: 'suspended',
  address: null,
  city: 'Cali',
  description: null,
};

export const pendingVenue: EstablishmentDetail = {
  ...baseVenue,
  id: 'e3',
  name: 'Sede Paz',
  slug: 'sede-paz',
  status: 'pending',
  address: 'Avenida 3 # 4-5',
  city: 'Medellín',
  description: 'Sede en aprovisionamiento.',
};

function membership(
  id: string,
  groups: string[],
  displayName: string,
  status = 'active',
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'e1',
    status,
    user: { email: `${id}@sede.test`, displayName },
    groups: groups.map((slug) => ({ slug, name: slug })),
  };
}

export const memberships: Record<string, EstablishmentMembership[]> = {
  e1: [
    membership('ana', ['owner'], 'Ana Dueña'),
    membership('luis', ['staff'], 'Luis Staff'),
  ],
  e2: [],
  e3: [],
};

export const reloadError = () => new Error('Falla temporal de membresías');
export const reloadCases = [
  { venue: baseVenue, label: 'Ana Dueña' },
  { venue: suspendedVenue, label: 'Sin propietario activo' },
];
