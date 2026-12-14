import { afterEach, describe, expect, it } from 'vitest';
import {
  PANEL_ACCESS,
  PANEL_SECTIONS,
  panelSection,
  sectionVisible,
  type PanelAccessCheck,
} from './panelAccess';

/** Doble de `usePermissions` + `useCapabilities` para ejercer la tabla. */
function access(overrides: {
  permissions?: Record<string, 'platform' | 'establishment' | 'own'>;
  capabilities?: string[];
}): PanelAccessCheck {
  const permissions = overrides.permissions ?? {};
  const capabilities = new Set(overrides.capabilities ?? []);
  return {
    requirePermission: (code, options) => {
      const granted = permissions[code];
      if (!granted) return false;
      const scope = options?.scope ?? 'tenant';
      if (scope === 'platform') return granted === 'platform';
      if (scope === 'own') return granted === 'own';
      if (scope === 'tenant') return granted !== 'own';
      return true;
    },
    hasCapability: (code) => capabilities.has(code),
  };
}

describe('panelAccess', () => {
  afterEach(() => {
    // Sin estado compartido: la tabla es estática.
  });

  it('expone una sola entrada por ruta con sus claves de permiso', () => {
    const paths = PANEL_SECTIONS.map((section) => section.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(PANEL_ACCESS['/panel/planes']).toMatchObject({
      permission: 'establishment:read',
    });
    expect(PANEL_ACCESS['/panel/reportes']).toMatchObject({ permission: 'report:read' });
  });

  it('declara capacidad de plan solo donde la API la exige', () => {
    const withCapability = PANEL_SECTIONS.filter((section) => section.capability);
    expect(withCapability.map((section) => section.path)).toEqual([
      '/panel/noticias',
      '/panel/eventos',
    ]);
    expect(PANEL_ACCESS['/panel/noticias']).toMatchObject({
      permission: 'establishment:read',
      capability: 'noticias.crear',
    });
    // Eventos se opera con la capacidad de la sede; la clave de lectura sola no
    // alcanza para mostrar ni montar la pantalla.
    expect(PANEL_ACCESS['/panel/eventos']).toMatchObject({
      permission: 'eventos:read',
      capability: 'eventos.gestionar',
    });
  });

  it('resuelve una sección por su ruta', () => {
    expect(panelSection('/panel/canchas')).toMatchObject({
      path: '/panel/canchas',
      permission: 'space:read',
    });
  });

  it('una noticia general la habilita el permiso de plataforma, no el plan', () => {
    const noticias = PANEL_ACCESS['/panel/noticias'];
    expect(noticias).toMatchObject({ platformPermission: 'news:create' });

    // Maestro sin sede: `news:create` de plataforma abre la sección aunque no
    // haya capacidad que acreditar.
    expect(
      sectionVisible(
        noticias,
        access({
          permissions: { 'establishment:read': 'platform', 'news:create': 'platform' },
        }),
      ),
    ).toBe(true);

    // Dueño de sede: el permiso de noticias de su sede no es de plataforma.
    expect(
      sectionVisible(
        noticias,
        access({
          permissions: { 'establishment:read': 'establishment', 'news:create': 'establishment' },
        }),
      ),
    ).toBe(false);
  });

  it('sectionVisible exige la clave base y, sin permiso de plataforma, la capacidad', () => {
    const noticias = PANEL_ACCESS['/panel/noticias'];

    // Sin la clave base no importa la capacidad.
    expect(
      sectionVisible(noticias, access({ capabilities: ['noticias.crear'] })),
    ).toBe(false);
    // Con la clave base y la capacidad de la sede, se abre.
    expect(
      sectionVisible(
        noticias,
        access({
          permissions: { 'establishment:read': 'establishment' },
          capabilities: ['noticias.crear'],
        }),
      ),
    ).toBe(true);
    // La clave base sin capacidad ni permiso de plataforma no abre la sección.
    expect(
      sectionVisible(
        noticias,
        access({ permissions: { 'establishment:read': 'establishment' } }),
      ),
    ).toBe(false);
    // Una sección sin capacidad no consulta el plan (un 404 de /capabilities no
    // la cierra).
    expect(
      sectionVisible(
        PANEL_ACCESS['/panel/reportes'],
        access({ permissions: { 'report:read': 'establishment' } }),
      ),
    ).toBe(true);
  });
});
