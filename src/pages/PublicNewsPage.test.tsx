/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createNews, resetOwnerContent } from '../mocks/ownerContentStore';
import { PublicNewsDetailPage } from './PublicNewsDetailPage';
import { PublicNewsPage } from './PublicNewsPage';

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'anonymous' }),
}));

afterEach(cleanup);

beforeEach(() => {
  resetOwnerContent();
});

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/noticias" element={<PublicNewsPage />} />
        <Route path="/noticias/:newsId" element={<PublicNewsDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

function publish(overrides: Partial<Parameters<typeof createNews>[0]> = {}) {
  return createNews({
    establishmentId: 'est-1',
    scope: 'venue',
    title: 'Torneo de fin de semana',
    category: 'Eventos',
    body: 'Inscripciones abiertas en la sede.\n\nCupos limitados.',
    imageUrl: null,
    endsAt: '2030-12-31',
    ...overrides,
  });
}

describe('listado público de noticias', () => {
  it('muestra un vacío honesto y no publica la siembra demo', () => {
    renderAt('/noticias');

    expect(
      screen.getByText(/Todavía no hay noticias publicadas/),
    ).toBeTruthy();
    expect(screen.queryByText('¡Nuevas canchas disponibles!')).toBeNull();
    expect(screen.getByText(/No mostramos/)).toBeTruthy();
  });

  it('lista solo lo publicado y filtra por alcance', () => {
    publish();
    publish({
      scope: 'general',
      establishmentId: null,
      title: 'Aviso para todas las sedes',
      category: 'Avisos',
    });

    renderAt('/noticias');

    expect(screen.getByText('Torneo de fin de semana')).toBeTruthy();
    expect(screen.getByText('Aviso para todas las sedes')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Generales/ }));

    expect(screen.getByText('Aviso para todas las sedes')).toBeTruthy();
    expect(screen.queryByText('Torneo de fin de semana')).toBeNull();
  });
});

describe('detalle público de noticias', () => {
  it('pinta el cuerpo real, comparte y aplica la meta', () => {
    const item = publish();

    renderAt(`/noticias/${item.id}`);

    expect(screen.getByRole('heading', { name: item.title })).toBeTruthy();
    expect(screen.getByText('Inscripciones abiertas en la sede.')).toBeTruthy();
    expect(screen.getByText('Cupos limitados.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'WhatsApp' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Copiar enlace' })).toBeTruthy();
    expect(document.title).toBe(`${item.title} | Global Sport`);
  });

  it('avisa cuando la noticia no existe o ya no está vigente', () => {
    renderAt('/noticias/no-existe');

    expect(
      screen.getByRole('heading', { name: 'Esta noticia no está disponible' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Ver noticias publicadas' }).getAttribute('href'),
    ).toBe('/noticias');
  });
});
