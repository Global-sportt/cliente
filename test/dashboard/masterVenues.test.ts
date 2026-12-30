import { describe, expect, it } from 'vitest';
import type { EstablishmentMembership } from '../../src/api/venue';
import {
  MASTER_VENUE_STATUS_LABEL,
  activeVenueOwners,
  lifecycleToggle,
  masterVenueStatus,
  ownerNames,
  venueLocation,
} from '../../src/dashboard/masterVenues';

function membership(
  id: string,
  status: string,
  groups: string[],
  displayName: string | null,
  email = `${id}@sede.test`,
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'est-1',
    status,
    user: { email, displayName },
    groups: groups.map((slug) => ({ slug, name: slug })),
  };
}

describe('masterVenueStatus', () => {
  it('traduce los estados del ciclo de vida y trata el resto como pendiente', () => {
    expect(masterVenueStatus('active')).toBe('active');
    expect(masterVenueStatus('suspended')).toBe('suspended');
    expect(masterVenueStatus('pending')).toBe('pending');
    expect(masterVenueStatus('otro')).toBe('pending');
    expect(MASTER_VENUE_STATUS_LABEL).toEqual({
      active: 'Activo',
      suspended: 'Suspendido',
      pending: 'Pendiente',
    });
  });
});

describe('lifecycleToggle', () => {
  it('ofrece suspender una sede activa y activar una suspendida', () => {
    expect(lifecycleToggle('active')).toEqual({ label: 'Desactivar', next: 'suspended' });
    expect(lifecycleToggle('suspended')).toEqual({ label: 'Activar', next: 'active' });
  });

  it('no ofrece transición para sedes pendientes', () => {
    expect(lifecycleToggle('pending')).toBeNull();
  });
});

describe('venueLocation', () => {
  it('une dirección y ciudad', () => {
    expect(venueLocation({ address: 'Calle 10 # 20-30', city: 'Barranquilla' })).toBe(
      'Calle 10 # 20-30, Barranquilla',
    );
  });

  it('no omite la ciudad cuando solo coincide con parte de la dirección', () => {
    expect(venueLocation({ address: 'Calle Calixto 10', city: 'Cali' })).toBe(
      'Calle Calixto 10, Cali',
    );
  });

  it('no repite la ciudad si ya viene como componente de la dirección', () => {
    expect(venueLocation({ address: 'Carrera 5, Barranquilla', city: 'barranquilla' })).toBe(
      'Carrera 5, Barranquilla',
    );
    expect(venueLocation({ address: 'Calle Calixto 10, Cali', city: 'Cali' })).toBe(
      'Calle Calixto 10, Cali',
    );
  });

  it('devuelve solo lo que exista y null si no hay ubicación', () => {
    expect(venueLocation({ address: '  Calle 8 ', city: null })).toBe('Calle 8');
    expect(venueLocation({ address: null, city: 'Cali' })).toBe('Cali');
    expect(venueLocation({ address: '   ', city: null })).toBeNull();
  });
});

describe('activeVenueOwners', () => {
  it('toma solo membresías activas con grupo owner', () => {
    const owners = activeVenueOwners([
      membership('ana', 'active', ['owner'], 'Ana Dueña'),
      membership('luis', 'active', ['staff'], 'Luis Staff'),
      membership('suspendida', 'suspended', ['owner'], 'Suspendida'),
      membership('invitada', 'invited', ['owner'], 'Invitada'),
    ]);

    expect(owners).toEqual([{ name: 'Ana Dueña', email: 'ana@sede.test' }]);
  });

  it('usa el correo si no hay nombre visible', () => {
    const owners = activeVenueOwners([
      membership('sin-nombre', 'active', ['owner'], null, 'duena@sede.test'),
    ]);

    expect(owners).toEqual([{ name: 'duena@sede.test', email: 'duena@sede.test' }]);
  });

  it('resume nombres o devuelve null cuando no hay propietario activo', () => {
    expect(ownerNames([])).toBeNull();
    expect(
      ownerNames([
        { name: 'Ana Dueña', email: 'ana@sede.test' },
        { name: 'Luis Dueño', email: 'luis@sede.test' },
      ]),
    ).toBe('Ana Dueña, Luis Dueño');
  });
});
