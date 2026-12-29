/** @vitest-environment jsdom */
import { makeCases } from './mocks/EventosLayout.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/components/AppHeader', () => ({ AppHeader: () => <header>cabecera</header> }));

import { EventosLayout } from '../../src/components/EventosLayout';

afterEach(cleanup);

describe('EventosLayout', () => {
  it('envuelve la ruta hija con la cabecera y el main de la app', () => {
    render(
      <MemoryRouter initialEntries={makeCases()}>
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
