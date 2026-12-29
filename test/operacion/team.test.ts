import {
  sampleData,
  membership,
  mockMembership,
  mockMembership2,
  makeMembership,
  mockMembership3,
  mockMembership4,
  makeMembership2,
  mockMembership5,
  mockMembership6,
  mockMembership7,
  makeCanReactivate,
  makeCanReactivate2,
  makeInvitedFilterTeam,
  makeFilterTeam,
  makeFilterTeam2,
  makeRemovedFilterTeam,
  mockEmail,
} from './mocks/team.mock';
import { describe, expect, it } from 'vitest';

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
} from '../../src/operacion/team';

const owner = membership(mockMembership, mockMembership2, makeMembership());
const secondOwner = membership(mockMembership3, mockMembership2, makeMembership());
const admin = membership(mockMembership4, mockMembership2, makeMembership2(), mockMembership5);
const invited = membership(mockMembership6, mockMembership6, makeMembership2());
const suspended = membership(mockMembership7, mockMembership7, makeMembership2());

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
      { ...target, status: sampleData.status },
      makeCanReactivate(),
    );

    expect(decision.allowed).toBe(false);
  });

  it('permite reactivar staff y dueños desde plataforma', () => {
    const team = toTeam([owner, suspended]);
    const target = team.find((item) => item.id === 'suspended') as TeamMember;

    expect(canReactivate(target, makeCanReactivate()).allowed).toBe(true);
    expect(
      canReactivate({ ...target, role: sampleData.role }, makeCanReactivate2())
        .allowed,
    ).toBe(true);
  });
});

describe('filterTeam y utilidades', () => {
  it('filtra por estado y por nombre o correo', () => {
    const team = toTeam([owner, admin, invited]);

    expect(filterTeam(team, makeInvitedFilterTeam())).toHaveLength(1);
    expect(filterTeam(team, makeFilterTeam())).toHaveLength(1);
    expect(filterTeam(team, makeFilterTeam2())).toHaveLength(3);
    expect(filterTeam(team, makeRemovedFilterTeam())).toHaveLength(0);
  });

  it('reserva el grupo owner a plataforma', () => {
    expect(assignableGroups(makeCanReactivate())).toEqual(['staff']);
    expect(assignableGroups(makeCanReactivate2())).toEqual(['owner', 'staff']);
  });

  it('acepta UUID y rechaza correos', () => {
    expect(isUserId(sampleData.isUserIdInput)).toBe(true);
    expect(isUserId(mockEmail)).toBe(false);
    expect(isUserId(sampleData.isUserIdInput2)).toBe(false);
  });
});
