/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { NotFoundPage } from './NotFoundPage';

const originalHistoryLength = Object.getOwnPropertyDescriptor(
  window.history,
  'length',
);

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <NotFoundPage />
    </MemoryRouter>,
  );
}

function mockHistoryLength(value: number) {
  Object.defineProperty(window.history, 'length', {
    configurable: true,
    get: () => value,
  });
}

afterEach(() => {
  cleanup();
  if (originalHistoryLength) {
    Object.defineProperty(window.history, 'length', originalHistoryLength);
  } else {
    delete (window.history as unknown as { length?: number }).length;
  }
  document.head
    .querySelectorAll('meta[name="robots"], meta[name="description"], meta[property^="og:"]')
    .forEach((node) => node.remove());
});

describe('NotFoundPage', () => {
  it('marca la vista como noindex porque la SPA no devuelve 404 real', () => {
    renderAt('/ruta-que-no-existe');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Esta página no existe' }),
    ).toBeTruthy();
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content'),
    ).toBe('noindex,follow');
    expect(document.title).toBe('Esta página no existe | Global Sport');
    expect(
      document.head
        .querySelector('meta[name="description"]')
        ?.getAttribute('content'),
    ).toMatch(/enlace puede estar roto o la página se movió/);
  });

  it('en contexto público ofrece inicio, sedes, planes y volver atrás', () => {
    renderAt('/ruta-que-no-existe');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Esta página no existe' }),
    ).toBeTruthy();
    expect(
      screen.getByText(/El enlace puede estar roto o la página se movió/),
    ).toBeTruthy();

    const homeLink = screen.getByRole('link', { name: 'Volver al inicio' });
    expect(homeLink.getAttribute('href')).toBe('/');
    const venuesLink = screen.getByRole('link', { name: 'Explorar sedes' });
    expect(venuesLink.getAttribute('href')).toBe('/sedes');
    const plansLink = screen.getByRole('link', { name: 'Conoce los planes' });
    expect(plansLink.getAttribute('href')).toBe('/planes');
    expect(screen.getByRole('button', { name: 'Volver atrás' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Volver al panel' })).toBeNull();
  });

  it('en contexto de panel adapta copy y acciones', () => {
    renderAt('/panel/seccion-inexistente');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Esta página no existe' }),
    ).toBeTruthy();
    expect(
      screen.getByText(/Tu sesión y tu sede siguen activas/),
    ).toBeTruthy();
    expect(
      screen.getByText(/La ruta no existe o cambió de lugar/),
    ).toBeTruthy();

    const panelLink = screen.getByRole('link', { name: 'Volver al panel' });
    expect(panelLink.getAttribute('href')).toBe('/panel');
    const homeLink = screen.getByRole('link', { name: 'Ir al inicio' });
    expect(homeLink.getAttribute('href')).toBe('/');
    expect(screen.getByRole('button', { name: 'Volver atrás' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Explorar sedes' })).toBeNull();
    expect(document.title).toBe('Esta página no existe | Panel | Global Sport');
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content'),
    ).toBe('noindex,follow');
  });

  it('volver atrás usa el historial cuando existe', async () => {
    mockHistoryLength(2);
    render(
      <MemoryRouter
        initialEntries={['/ruta-previa', '/ruta-inexistente']}
        initialIndex={1}
      >
        <Routes>
          <Route path="/ruta-previa" element={<p>Ruta previa</p>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver atrás' }));

    expect(await screen.findByText('Ruta previa')).toBeTruthy();
  });

  it('volver atrás cae al inicio cuando no hay historial en jsdom', async () => {
    mockHistoryLength(1);
    render(
      <MemoryRouter initialEntries={['/ruta-inexistente']}>
        <Routes>
          <Route path="/" element={<p>Inicio de prueba</p>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Volver atrás' }));

    expect(await screen.findByText('Inicio de prueba')).toBeTruthy();
  });
});
