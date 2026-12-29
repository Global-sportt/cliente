/** @vitest-environment jsdom */
import { restrictions } from './mocks/AccessDeniedPage.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { AccessDeniedPage } from '../../src/pages/AccessDeniedPage';

afterEach(cleanup);

function renderPage(element: React.ReactElement) {
  return render(<MemoryRouter>{element}</MemoryRouter>);
}

describe('AccessDeniedPage', () => {
  it('presenta la función premium con beneficios y CTA sin códigos técnicos', () => {
    renderPage(
      <AccessDeniedPage {...restrictions.events} />,
    );

    expect(
      screen.getByRole('heading', { name: 'Tu plan no incluye esta función' }),
    ).toBeTruthy();
    expect(screen.getByText('Eventos deportivos')).toBeTruthy();
    expect(screen.getByText('Crear competencias y calendarios')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Ver planes y mejorar' }).getAttribute('href'),
    ).toBe('/panel/planes');
    expect(screen.queryByText('eventos.gestionar')).toBeNull();
    expect(screen.queryByText(/establishment:read/)).toBeNull();
  });

  it('no muestra códigos técnicos cuando el plan no se pudo verificar', () => {
    renderPage(
      <AccessDeniedPage {...restrictions.news} />,
    );

    expect(
      screen.getByRole('heading', { name: 'No pudimos verificar el plan de esta sede' }),
    ).toBeTruthy();
    expect(screen.queryByText('noticias.crear')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ver planes y mejorar' })).toBeNull();
  });

  it('explica la falta de permiso sin exponer la clave ni el alcance', () => {
    renderPage(
      <AccessDeniedPage {...restrictions.platformReports} />,
    );

    expect(
      screen.getByRole('heading', { name: 'No tienes permiso para esta pantalla' }),
    ).toBeTruthy();
    expect(screen.queryByText('report:read')).toBeNull();
    expect(screen.queryByText('plataforma')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ver planes y mejorar' })).toBeNull();
  });
});
