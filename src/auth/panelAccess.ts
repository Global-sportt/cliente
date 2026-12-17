import type { CapabilityCode } from '../api/capabilities';
import type { PermissionScopeRequirement } from './permissionScope';

/**
 * Declaración única de acceso para las rutas privadas del panel y su menú.
 *
 * Cada sección declara la clave de permiso de la API y, si aplica, la
 * capacidad de plan. Ni las rutas ni el menú comparan grupos, roles o nombres
 * de plan: ambos leen esta tabla, así que no pueden divergir.
 */
export interface PanelSection {
  path: string;
  label: string;
  icon: string;
  /** Se enlaza desde Configuración cuando el dueño puede abrirla. */
  inSettings?: boolean;
  end?: boolean;
  permission: string;
  scope?: PermissionScopeRequirement;
  capability?: CapabilityCode;
  /**
   * Permiso de plataforma que sustituye a la capacidad de la sede. Una noticia
   * general la publica el Maestro (`news:create` de plataforma) sin depender
   * del plan de una sede, así que la pantalla no puede quedar cerrada por una
   * capacidad que no aplica.
   */
  platformPermission?: string;
}

// Los tres destinos comparten el permiso de lectura de turnos de la sede.
export const SHIFT_VIEWS = {
  history: { path: '/panel/turnos/historial', label: 'Historial de turnos' },
  reports: { path: '/panel/turnos/reportes', label: 'Reportes de turnos' },
} as const;

const PANEL_SECTION_DEFS = [
  {
    path: '/panel',
    label: 'Dashboard',
    icon: 'home',
    end: true,
    permission: 'establishment:read',
  },
  {
    path: '/panel/establecimientos',
    label: 'Mis Establecimientos',
    icon: 'store',
    permission: 'establishment:read',
  },
  {
    path: '/panel/canchas',
    label: 'Mis Canchas',
    icon: 'courts',
    permission: 'space:read',
  },
  {
    path: '/panel/reservas',
    label: 'Reservas',
    icon: 'calendar',
    permission: 'booking:read',
  },
  {
    path: '/panel/operacion',
    label: 'Operación del día',
    icon: 'shift',
    permission: 'shift:read',
  },
  {
    path: '/panel/equipo',
    label: 'Administrar usuarios',
    inSettings: true,
    icon: 'team',
    permission: 'membership:read',
  },
  {
    path: '/panel/chat',
    label: 'Mensajes',
    icon: 'chat',
    permission: 'chat:read',
  },
  {
    path: '/panel/notificaciones',
    label: 'Notificaciones',
    icon: 'bell',
    permission: 'booking:read',
  },
  {
    path: '/panel/noticias',
    label: 'Noticias',
    icon: 'news',
    permission: 'establishment:read',
    capability: 'noticias.crear',
    // Publicar una noticia general es del Maestro y no exige plan de sede.
    platformPermission: 'news:create',
  },
  {
    path: '/panel/promociones',
    label: 'Promociones',
    icon: 'tag',
    permission: 'price:read',
  },
  {
    path: '/panel/codigos',
    label: 'Códigos Promocionales',
    icon: 'ticket',
    permission: 'price:manage',
  },
  {
    path: '/panel/creditos',
    label: 'Créditos',
    icon: 'credits',
    permission: 'payment:read',
  },
  {
    path: '/panel/eventos',
    label: 'Eventos',
    icon: 'trophy',
    permission: 'eventos:read',
    capability: 'eventos.gestionar',
  },
  {
    path: '/panel/calendario',
    label: 'Calendario',
    icon: 'calendar',
    permission: 'booking:read',
  },
  {
    path: '/panel/cartera',
    label: 'Cartera',
    icon: 'wallet',
    permission: 'credit:read',
  },
  {
    path: '/panel/reportes',
    label: 'Reportes',
    icon: 'chart',
    permission: 'report:read',
  },
  {
    path: '/panel/planes',
    label: 'Mi plan',
    icon: 'plan',
    permission: 'establishment:read',
  },
  {
    path: '/panel/configuracion',
    label: 'Configuración',
    icon: 'settings',
    permission: 'establishment:update',
  },
] as const satisfies readonly PanelSection[];

export type PanelSectionPath = (typeof PANEL_SECTION_DEFS)[number]['path'];

/** Lista ancha (`PanelSection`) para rutas y menú; conserva las claves literales. */
export const PANEL_SECTIONS: readonly PanelSection[] = PANEL_SECTION_DEFS;

export const PANEL_ACCESS = Object.fromEntries(
  PANEL_SECTION_DEFS.map((section) => [section.path, section]),
) as Record<PanelSectionPath, PanelSection>;

export function panelSection(path: PanelSectionPath): PanelSection {
  return PANEL_ACCESS[path];
}

/** Predicados que comparten el menú y las rutas: no se reimplementan. */
export interface PanelAccessCheck {
  /** `usePermissions().requirePermission`. */
  requirePermission: (
    code: string,
    options?: { scope?: PermissionScopeRequirement },
  ) => boolean;
  /** `useCapabilities().hasCapability`. */
  hasCapability: (code: CapabilityCode) => boolean;
}

/**
 * ¿La sesión puede ver y abrir esta sección?
 *
 * Exige la clave base con su alcance y, si la sección declara capacidad, la
 * capacidad de la sede **o** el permiso de plataforma que la sustituye (una
 * noticia general no depende del plan de la sede). Una sección sin capacidad
 * no consulta el plan, así que un fallo de `/capabilities` no la cierra.
 */
export function sectionVisible(
  section: PanelSection,
  access: PanelAccessCheck,
): boolean {
  if (
    !access.requirePermission(section.permission, {
      scope: section.scope ?? 'tenant',
    })
  ) {
    return false;
  }
  if (!section.capability) return true;
  if (
    section.platformPermission &&
    access.requirePermission(section.platformPermission, { scope: 'platform' })
  ) {
    return true;
  }
  return access.hasCapability(section.capability);
}
