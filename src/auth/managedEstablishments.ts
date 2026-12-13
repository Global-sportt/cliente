import type { MyEstablishment } from '../api/establishments';

const MANAGER_GROUPS = ['owner', 'staff'] as const;

export const CREATE_ESTABLISHMENT_PATH = '/crear-establecimiento';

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

/**
 * Rutas públicas a las que el login debe volver (p. ej. la ficha de un evento
 * desde la que se pidió iniciar sesión). Se aceptan solo rutas conocidas para
 * no convertir `from` en un destino arbitrario.
 */
export function isPublicReturnPath(path: string): boolean {
  return /^\/eventos-publicos(?:\/[^/]+)?\/?$/i.test(routePathname(path));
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
export function resolveLoginRedirect(
  memberships: MyEstablishment[],
  from?: string | null,
): string {
  // El wizard también sirve a cuentas existentes (jugador, equipo o dueño
  // multisede), así que un returnTo explícito siempre vuelve a él.
  if (from && routePathname(from) === CREATE_ESTABLISHMENT_PATH) {
    return CREATE_ESTABLISHMENT_PATH;
  }

  if (needsEstablishmentOnboarding(memberships)) {
    return CREATE_ESTABLISHMENT_PATH;
  }

  const defaultDest = defaultAuthenticatedPath(memberships);

  if (!from || from === '/login' || from === '/') {
    return defaultDest;
  }

  if (isPanelPath(from) && managedEstablishments(memberships).length === 0) {
    return '/';
  }

  return from;
}
