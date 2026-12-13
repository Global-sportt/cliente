/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./pages/VenuesPage', () => ({ VenuesPage: () => <p>catálogo de sedes</p> }));
vi.mock('./pages/CityVenuesPage', () => ({
  CityVenuesPage: () => <p>sedes por ciudad</p>,
}));
vi.mock('./pages/SportVenuesPage', () => ({
  SportVenuesPage: () => <p>sedes por deporte</p>,
}));
vi.mock('./pages/VenueDetailPage', () => ({
  VenueDetailPage: () => <p>ficha de sede</p>,
}));
vi.mock('./pages/SiteMapPage', () => ({ SiteMapPage: () => <p>mapa del sitio</p> }));
vi.mock('./pages/PublicNewsPage', () => ({
  PublicNewsPage: () => <p>listado de noticias</p>,
}));
vi.mock('./pages/PublicNewsDetailPage', () => ({
  PublicNewsDetailPage: () => <p>detalle de noticia</p>,
}));
vi.mock('./pages/PublicConvocatoriasPage', () => ({
  PublicConvocatoriasPage: () => <p>convocatorias públicas</p>,
}));
vi.mock('./pages/PublicEventosPage', () => ({
  PublicEventosPage: () => <p>eventos públicos</p>,
}));
vi.mock('./pages/PublicEventoDetailPage', () => ({
  PublicEventoDetailPage: () => <p>detalle de evento público</p>,
}));
vi.mock('./pages/RootPage', () => ({ RootPage: () => <p>portada</p> }));
vi.mock('./pages/NotFoundPage', () => ({
  NotFoundPage: () => <p>no encontrado</p>,
}));

import App from './App';

afterEach(() => {
  cleanup();
});

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

describe('tabla de rutas integrada', () => {
  it.each([
    ['/sedes', 'catálogo de sedes'],
    ['/sedes/ciudad/bogota', 'sedes por ciudad'],
    ['/sedes/deporte/futbol', 'sedes por deporte'],
    ['/sedes/sede-norte', 'ficha de sede'],
    ['/mapa-del-sitio', 'mapa del sitio'],
    ['/noticias', 'listado de noticias'],
    ['/noticias/noticia-1', 'detalle de noticia'],
    ['/convocatorias', 'convocatorias públicas'],
    ['/eventos-publicos', 'eventos públicos'],
    ['/eventos-publicos/ev-1', 'detalle de evento público'],
  ])('%s resuelve a su página pública', (path, text) => {
    renderAt(path);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('las publicaciones y el catálogo viven fuera del asistente de alta', () => {
    renderAt('/noticias');

    expect(screen.getByText('listado de noticias')).toBeTruthy();
    expect(screen.queryByText('portada')).toBeNull();
  });

  it('una ruta desconocida cae en "no encontrado"', () => {
    renderAt('/ruta-inexistente');
    expect(screen.getByText('no encontrado')).toBeTruthy();
  });
});
