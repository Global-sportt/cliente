/** @vitest-environment jsdom */
import { makeCases, mockRenderAt, mockRenderAt2 } from './mocks/App.routes.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/pages/VenuesPage', () => ({ VenuesPage: () => <p>catálogo de sedes</p> }));
vi.mock('../../src/pages/CityVenuesPage', () => ({
  CityVenuesPage: () => <p>sedes por ciudad</p>,
}));
vi.mock('../../src/pages/SportVenuesPage', () => ({
  SportVenuesPage: () => <p>sedes por deporte</p>,
}));
vi.mock('../../src/pages/VenueDetailPage', () => ({
  VenueDetailPage: () => <p>ficha de sede</p>,
}));
vi.mock('../../src/pages/SiteMapPage', () => ({ SiteMapPage: () => <p>mapa del sitio</p> }));
vi.mock('../../src/pages/PublicNewsPage', () => ({
  PublicNewsPage: () => <p>listado de noticias</p>,
}));
vi.mock('../../src/pages/PublicNewsDetailPage', () => ({
  PublicNewsDetailPage: () => <p>detalle de noticia</p>,
}));
vi.mock('../../src/pages/PublicConvocatoriasPage', () => ({
  PublicConvocatoriasPage: () => <p>convocatorias públicas</p>,
}));
vi.mock('../../src/pages/PublicEventosPage', () => ({
  PublicEventosPage: () => <p>eventos públicos</p>,
}));
vi.mock('../../src/pages/PublicEventoDetailPage', () => ({
  PublicEventoDetailPage: () => <p>detalle de evento público</p>,
}));
vi.mock('../../src/pages/RootPage', () => ({ RootPage: () => <p>portada</p> }));
vi.mock('../../src/pages/NotFoundPage', () => ({
  NotFoundPage: () => <p>no encontrado</p>,
}));

import App from '../../src/App';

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
  it.each(makeCases())('%s resuelve a su página pública', (path, text) => {
    renderAt(path);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('las publicaciones y el catálogo viven fuera del asistente de alta', () => {
    renderAt(mockRenderAt);

    expect(screen.getByText('listado de noticias')).toBeTruthy();
    expect(screen.queryByText('portada')).toBeNull();
  });

  it('una ruta desconocida cae en "no encontrado"', () => {
    renderAt(mockRenderAt2);
    expect(screen.getByText('no encontrado')).toBeTruthy();
  });
});
