import { describe, expect, it } from 'vitest';
import { PANEL_ACCESS, PANEL_SECTIONS, panelSection } from './panelAccess';

describe('declaración de acceso del panel', () => {
  it('cada sección declara permiso y, si aplica, capacidad', () => {
    const paths = PANEL_SECTIONS.map((section) => section.path);

    expect(paths).toContain('/panel');
    expect(paths).toContain('/panel/operacion');
    expect(paths).toContain('/panel/equipo');
    expect(paths).toContain('/panel/eventos');
    expect(paths).toContain('/panel/cartera');
    expect(new Set(paths).size).toBe(paths.length);

    for (const section of PANEL_SECTIONS) {
      expect(section.permission).toMatch(/^[a-z]+:[a-z]+$/);
      expect(section.label.length).toBeGreaterThan(0);
      expect(section.icon.length).toBeGreaterThan(0);
    }
  });

  it('noticias exige la capacidad del plan además del permiso', () => {
    const noticias = panelSection('/panel/noticias');

    expect(noticias.capability).toBe('noticias.crear');
    expect(noticias.permission).toBe('establishment:read');
  });

  it('PANEL_ACCESS indexa las mismas secciones que la lista', () => {
    for (const section of PANEL_SECTIONS) {
      expect(PANEL_ACCESS[section.path as keyof typeof PANEL_ACCESS]).toBe(section);
    }
  });

  it('eventos se lee con `eventos:read` de la sede', () => {
    expect(panelSection('/panel/eventos').permission).toBe('eventos:read');
  });
});
