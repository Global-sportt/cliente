import type { MembershipStatus } from '../api/establishments';
import type { EstablishmentMembership } from '../api/venue';

/**
 * Reglas de presentación del equipo de una sede.
 *
 * No conceden permisos ni reproducen el PDP: la API sigue siendo la autoridad
 * y responde 403/409 cuando una acción no aplica. Aquí solo se decide qué se
 * puede ofrecer y qué explicación se muestra.
 */

export type TeamRole = 'owner' | 'staff' | 'member';

export const MEMBERSHIP_STATUS_LABEL: Record<MembershipStatus, string> = {
  active: 'Activo',
  invited: 'Invitado',
  suspended: 'Suspendido',
  removed: 'Retirado',
};

export const MEMBERSHIP_STATUS_BADGE: Record<MembershipStatus, string> = {
  active: 'badge-ok',
  invited: 'badge-warn',
  suspended: 'badge-warn',
  removed: 'badge-muted',
};

export const TEAM_ROLE_LABEL: Record<TeamRole, string> = {
  owner: 'Dueño',
  staff: 'Administrador',
  member: 'Miembro',
};

export interface TeamMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  status: MembershipStatus;
  role: TeamRole;
  groupSlug: string | null;
}

function roleOf(membership: EstablishmentMembership): TeamRole {
  if (membership.groups.some((group) => group.slug === 'owner')) return 'owner';
  if (membership.groups.some((group) => group.slug === 'staff')) return 'staff';
  return 'member';
}

export function toTeamMember(
  membership: EstablishmentMembership,
): TeamMember {
  const role = roleOf(membership);
  return {
    id: membership.id,
    userId: membership.userId,
    name: membership.user?.displayName?.trim() || membership.user?.email || '',
    email: membership.user?.email ?? '',
    status: membership.status as MembershipStatus,
    role,
    groupSlug: membership.groups[0]?.slug ?? null,
  };
}

/** El dueño va primero, luego administradores y miembros; activos antes que el resto. */
export function sortTeam(team: readonly TeamMember[]): TeamMember[] {
  const roleRank: Record<TeamRole, number> = { owner: 0, staff: 1, member: 2 };
  const statusRank: Record<MembershipStatus, number> = {
    active: 0,
    invited: 1,
    suspended: 2,
    removed: 3,
  };
  return [...team].sort(
    (left, right) =>
      roleRank[left.role] - roleRank[right.role] ||
      statusRank[left.status] - statusRank[right.status] ||
      (left.name || left.email).localeCompare(right.name || right.email, 'es'),
  );
}

export function toTeam(
  memberships: readonly EstablishmentMembership[],
): TeamMember[] {
  return sortTeam(memberships.map(toTeamMember));
}

export interface TeamSummary {
  total: number;
  active: number;
  invited: number;
  suspended: number;
  removed: number;
  owners: number;
  admins: number;
}

export function summarizeTeam(team: readonly TeamMember[]): TeamSummary {
  const summary: TeamSummary = {
    total: team.length,
    active: 0,
    invited: 0,
    suspended: 0,
    removed: 0,
    owners: 0,
    admins: 0,
  };
  for (const member of team) {
    summary[member.status] += 1;
    if (member.status !== 'active') continue;
    if (member.role === 'owner') summary.owners += 1;
    if (member.role === 'staff') summary.admins += 1;
  }
  return summary;
}

export function activeOwners(team: readonly TeamMember[]): TeamMember[] {
  return team.filter(
    (member) => member.status === 'active' && member.role === 'owner',
  );
}

export function isLastActiveOwner(
  team: readonly TeamMember[],
  member: TeamMember,
): boolean {
  return (
    member.status === 'active' &&
    member.role === 'owner' &&
    activeOwners(team).length <= 1
  );
}

export interface Decision {
  allowed: boolean;
  reason?: string;
}

/**
 * Baja operativa por desactivación (`PATCH status: suspended`). No borra la
 * membresía ni la cuenta; el historial de la sede se conserva.
 */
export function canDeactivate(
  team: readonly TeamMember[],
  member: TeamMember,
): Decision {
  if (member.status === 'removed') {
    return { allowed: false, reason: 'La membresía ya fue retirada de la sede.' };
  }
  if (member.status !== 'active') {
    return { allowed: false, reason: 'La membresía no está activa.' };
  }
  if (isLastActiveOwner(team, member)) {
    return {
      allowed: false,
      reason:
        'La sede necesita al menos un dueño activo. Asigna otro dueño antes de desactivar este.',
    };
  }
  return { allowed: true };
}

export function canReactivate(
  member: TeamMember,
  options: { isPlatformAdmin: boolean },
): Decision {
  if (member.status === 'active') {
    return { allowed: false, reason: 'La membresía ya está activa.' };
  }
  if (member.role === 'owner' && !options.isPlatformAdmin) {
    return {
      allowed: false,
      reason:
        'Solo la plataforma puede reactivar a un dueño. Un dueño no puede restaurar privilegios de dueño.',
    };
  }
  return { allowed: true };
}

/** Grupos que el actor puede asignar. `owner` queda reservado a plataforma. */
export function assignableGroups(options: {
  isPlatformAdmin: boolean;
}): Array<'staff' | 'owner'> {
  return options.isPlatformAdmin ? ['owner', 'staff'] : ['staff'];
}

export interface TeamFilters {
  status?: MembershipStatus | 'all';
  query?: string;
}

export function filterTeam(
  team: readonly TeamMember[],
  { status = 'all', query = '' }: TeamFilters = {},
): TeamMember[] {
  const term = query.trim().toLowerCase();
  return team.filter((member) => {
    if (status !== 'all' && member.status !== status) return false;
    if (!term) return true;
    return (
      member.name.toLowerCase().includes(term) ||
      member.email.toLowerCase().includes(term)
    );
  });
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** El alta de la API recibe `userId` (UUID), no correo. */
export function isUserId(value: string): boolean {
  return UUID_PATTERN.test(value.trim());
}

export function teamMemberLabel(member: TeamMember): string {
  return member.name || member.email || 'Miembro sin nombre';
}
