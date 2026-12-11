import type { MyEstablishment } from '../api/establishments';

const MANAGER_GROUPS = ['owner', 'staff'] as const;

export const CREATE_ESTABLISHMENT_PATH = '/registro/establecimiento';

function routePathname(path: string): string {
  const [pathname] = path.split(/[?#]/, 1);
  try {
    // Decode segment text while preserving encoded URL separators.
    return decodeURI(pathname);
  } catch {
    return pathname;
  }
}

export function isAccountPath(path: string): boolean {
  return /^\/cuenta\/*$/i.test(routePathname(path));
}

export function isPanelPath(path?: string | null): boolean {
  return /^\/panel(?:\/|$)/i.test(routePathname(path ?? ''));
}

export function isTenantPanelPath(path: string): boolean {
  return /^\/panel\/[^/]+\/(?:espacios|recaudo)\/*$/i.test(routePathname(path));
}

export function isActiveManagerMembership(membership: MyEstablishment): boolean {
  return (
    membership.status === 'active' &&
    MANAGER_GROUPS.some((group) => membership.groups.includes(group))
  );
}

export function managedEstablishments(memberships: MyEstablishment[]): MyEstablishment[] {
  return memberships.filter(isActiveManagerMembership);
}

export function hasActiveVenueMembership(memberships: MyEstablishment[]): boolean {
  return memberships.some((membership) => membership.status === 'active');
}

/** Las membresías activas de jugador también permiten omitir el alta inicial. */
export function needsEstablishmentOnboarding(memberships: MyEstablishment[]): boolean {
  return !hasActiveVenueMembership(memberships);
}

function defaultAuthenticatedPath(memberships: MyEstablishment[]): string {
  return managedEstablishments(memberships).length > 0 ? '/panel' : '/';
}

/** Destino por defecto tras iniciar sesión. */
export function postLoginPath(memberships: MyEstablishment[]): string {
  return needsEstablishmentOnboarding(memberships)
    ? CREATE_ESTABLISHMENT_PATH
    : defaultAuthenticatedPath(memberships);
}

/**
 * Si el usuario ya no debe ver el formulario de sede (p. ej. solo jugador), devuelve la ruta.
 */
export function registerEstablishmentSkipRedirect(
  memberships: MyEstablishment[],
): string | null {
  if (needsEstablishmentOnboarding(memberships)) {
    return null;
  }
  return defaultAuthenticatedPath(memberships);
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

  const defaultDest = defaultAuthenticatedPath(memberships);

  if (
    !from ||
    from === '/login' ||
    from === '/' ||
    from === CREATE_ESTABLISHMENT_PATH
  ) {
    return defaultDest;
  }

  if (isPanelPath(from) && managedEstablishments(memberships).length === 0) {
    return '/';
  }

  return from;
}
