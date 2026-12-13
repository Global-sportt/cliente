/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));

import { EventosLayout } from './EventosLayout';

afterEach(cleanup);

describe('EventosLayout', () => {
  it('envuelve la ruta hija con la cabecera y el main de la app', () => {
    render(
      <MemoryRouter initialEntries={['/eventos']}>
        <Routes>
          <Route element={<EventosLayout />}>
            <Route path="/eventos" element={<p>vitrina de eventos</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('cabecera')).toBeTruthy();
    expect(screen.getByRole('main').textContent).toBe('vitrina de eventos');
  });
});
