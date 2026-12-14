import type { PermissionScope } from '../api/permissions';

/**
 * Alcance que exige una pantalla o una acción del portal.
 *
 * - `tenant`: operar toda la sede (`establishment`) o la plataforma.
 * - `platform`: solo la plataforma (Maestro). Una clave de sede no sirve.
 * - `own`: solo recursos propios (`own`).
 * - `any`: cualquiera de los tres alcances.
 */
export type PermissionScopeRequirement = 'tenant' | 'platform' | 'own' | 'any';

/**
 * Comprueba una clave contra el mapa que devuelve la API. Un código ausente no
 * concede nada: la API sigue siendo la autoridad y responderá 403.
 */
export function hasPermission(
  permissions: Record<string, PermissionScope>,
  code: string,
  scope: PermissionScopeRequirement,
): boolean {
  const granted = permissions[code];
  if (!granted) return false;

  switch (scope) {
    case 'tenant':
      return granted === 'establishment' || granted === 'platform';
    case 'platform':
      // Un alcance de sede no habilita una acción de plataforma: publicar una
      // noticia general es potestad del Maestro, no de un dueño.
      return granted === 'platform';
    case 'own':
      return granted === 'own';
    case 'any':
      return true;
  }
}
