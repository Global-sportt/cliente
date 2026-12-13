import { afterEach, describe, expect, it } from 'vitest';
import { PANEL_ACCESS, PANEL_SECTIONS, panelSection } from './panelAccess';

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
});
