import type { MyEstablishment } from '../api/establishments';

const MANAGER_GROUPS = ['owner', 'staff'] as const;

export const CREATE_ESTABLISHMENT_PATH = '/registro/establecimiento';

export function isActiveManagerMembership(membership: MyEstablishment): boolean {
  return (
    membership.status === 'active' &&
    MANAGER_GROUPS.some((group) => membership.groups.includes(group))
  );
}

export function managedEstablishments(memberships: MyEstablishment[]): MyEstablishment[] {
  return memberships.filter(isActiveManagerMembership);
}

export function needsEstablishmentOnboarding(memberships: MyEstablishment[]): boolean {
  return managedEstablishments(memberships).length === 0;
}

/** Destino por defecto tras iniciar sesión. */
export function postLoginPath(memberships: MyEstablishment[]): string {
  return needsEstablishmentOnboarding(memberships)
    ? CREATE_ESTABLISHMENT_PATH
    : '/panel';
}

/**
 * Respeta `from` del login salvo que el usuario ya tenga sedes y venga del onboarding.
 */
export function resolveLoginRedirect(
  memberships: MyEstablishment[],
  from?: string | null,
): string {
  if (needsEstablishmentOnboarding(memberships)) {
    return CREATE_ESTABLISHMENT_PATH;
  }
  if (
    !from ||
    from === '/login' ||
    from === '/' ||
    from === CREATE_ESTABLISHMENT_PATH
  ) {
    return '/panel';
  }
  return from;
}