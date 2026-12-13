import { describe, expect, it } from 'vitest';
import type { EstablishmentMembership } from '../api/venue';
import {
  activeOwners,
  assignableGroups,
  canDeactivate,
  canReactivate,
  filterTeam,
  isUserId,
  summarizeTeam,
  teamMemberLabel,
  toTeam,
  type TeamMember,
} from './team';

function membership(
  id: string,
  status: string,
  groups: string[],
  name: string | null = `Persona ${id}`,
): EstablishmentMembership {
  return {
    id,
    userId: `user-${id}`,
    establishmentId: 'est-1',
    status,
    user: { email: `${id}@sede.test`, displayName: name },
    groups: groups.map((slug) => ({ slug, name: slug })),
  };
}

const owner = membership('owner', 'active', ['owner']);
const secondOwner = membership('owner-2', 'active', ['owner']);
const admin = membership('admin', 'active', ['staff'], 'Ana Admin');
const invited = membership('invited', 'invited', ['staff']);
const suspended = membership('suspended', 'suspended', ['staff']);

describe('toTeam', () => {
  it('traduce rol y estado y deja al dueño primero', () => {
    const team = toTeam([admin, invited, owner]);

    expect(team.map((member) => member.role)).toEqual(['owner', 'staff', 'staff']);
    expect(team[0].status).toBe('active');
    expect(team[1].name).toBe('Ana Admin');
  });

  it('usa el correo cuando no hay nombre y evita filas vacías', () => {
    const team = toTeam([membership('sin-nombre', 'active', ['staff'], null)]);

    expect(teamMemberLabel(team[0])).toBe('sin-nombre@sede.test');
  });
});

describe('summarizeTeam', () => {
  it('cuenta estados y solo suma dueños y administradores activos', () => {
    const team = toTeam([owner, admin, invited, suspended]);
    const summary = summarizeTeam(team);

    expect(summary.total).toBe(4);
    expect(summary.active).toBe(2);
    expect(summary.invited).toBe(1);
    expect(summary.suspended).toBe(1);
    expect(summary.owners).toBe(1);
    expect(summary.admins).toBe(1);
  });
});

describe('canDeactivate', () => {
  it('bloquea al último dueño activo', () => {
    const team = toTeam([owner, admin]);
    const decision = canDeactivate(team, team[0]);

    expect(activeOwners(team)).toHaveLength(1);
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toContain('al menos un dueño activo');
  });

  it('permite desactivar al dueño cuando queda otro activo', () => {
    const team = toTeam([owner, secondOwner]);
    const decision = canDeactivate(team, team[0]);

    expect(decision.allowed).toBe(true);
  });

  it('solo permite desactivar membresías activas', () => {
    const team = toTeam([owner, admin, suspended]);
    const member = team.find((item) => item.id === 'suspended') as TeamMember;

    expect(canDeactivate(team, member).allowed).toBe(false);
  });
});

describe('canReactivate', () => {
  it('impide que un dueño reactive privilegios de dueño', () => {
    const team = toTeam([owner, secondOwner]);
    const target = team.find((item) => item.id === 'owner-2') as TeamMember;

    const decision = canReactivate(
      { ...target, status: 'suspended' },
      { isPlatformAdmin: false },
    );

    expect(decision.allowed).toBe(false);
  });

  it('permite reactivar staff y dueños desde plataforma', () => {
    const team = toTeam([owner, suspended]);
    const target = team.find((item) => item.id === 'suspended') as TeamMember;

    expect(canReactivate(target, { isPlatformAdmin: false }).allowed).toBe(true);
    expect(
      canReactivate({ ...target, role: 'owner' }, { isPlatformAdmin: true })
        .allowed,
    ).toBe(true);
  });
});

describe('filterTeam y utilidades', () => {
  it('filtra por estado y por nombre o correo', () => {
    const team = toTeam([owner, admin, invited]);

    expect(filterTeam(team, { status: 'invited' })).toHaveLength(1);
    expect(filterTeam(team, { query: 'ana' })).toHaveLength(1);
    expect(filterTeam(team, { query: 'sede.test' })).toHaveLength(3);
    expect(filterTeam(team, { status: 'removed' })).toHaveLength(0);
  });

  it('reserva el grupo owner a plataforma', () => {
    expect(assignableGroups({ isPlatformAdmin: false })).toEqual(['staff']);
    expect(assignableGroups({ isPlatformAdmin: true })).toEqual(['owner', 'staff']);
  });

  it('acepta UUID y rechaza correos', () => {
    expect(isUserId(' 3f8a2c94-1b7d-4e55-9a0c-4c2f1f2a9b71 ')).toBe(true);
    expect(isUserId('ana@example.com')).toBe(false);
    expect(isUserId('123')).toBe(false);
  });
});
