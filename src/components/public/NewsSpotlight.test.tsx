/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NewsSpotlight } from './NewsSpotlight';

const items = [
  {
    id: 'a',
    title: 'Torneo de fin de semana',
    summary: 'Inscripciones abiertas en la sede.',
    category: 'Eventos',
    scope: 'venue' as const,
    publishedAt: '2026-12-10T10:00:00.000Z',
    href: '/noticias/a',
  },
  {
    id: 'b',
    title: 'Aviso general',
    scope: 'general' as const,
    publishedAt: '2026-12-11T10:00:00.000Z',
    href: '/noticias/b',
  },
];

afterEach(cleanup);

describe('NewsSpotlight', () => {
  it('pinta solo las noticias que recibe, con fecha y enlace', () => {
    render(<NewsSpotlight items={items} />);

    expect(screen.getByRole('heading', { name: 'Últimas noticias' })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Torneo de fin de semana/ }).getAttribute('href')).toBe(
      '/noticias/a',
    );
    expect(screen.getByText('General')).toBeTruthy();
    expect(screen.getByText('Sede')).toBeTruthy();
    expect(screen.getAllByText(/2026/)).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Ver todas' }).getAttribute('href')).toBe(
      '/noticias',
    );
  });

  it('muestra el vacío honesto y respeta el límite', () => {
    const { rerender } = render(
      <NewsSpotlight items={items} limit={1} emptyMessage="Sin noticias todavía." />,
    );
    expect(screen.getAllByRole('listitem')).toHaveLength(1);

    rerender(<NewsSpotlight items={[]} emptyMessage="Sin noticias todavía." />);
    expect(screen.getByText('Sin noticias todavía.')).toBeTruthy();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('informa la carga sin inventar tarjetas', () => {
    render(<NewsSpotlight items={[]} loading loadingMessage="Cargando…" />);
    expect(screen.getByRole('status').textContent).toBe('Cargando…');
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('usa onSelect cuando el integrador maneja el click', () => {
    const onSelect = vi.fn();
    render(<NewsSpotlight items={[{ ...items[0], href: undefined }]} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: /Torneo de fin de semana/ }));
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });
});
