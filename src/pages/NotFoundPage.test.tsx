/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { NotFoundPage } from './NotFoundPage';

afterEach(() => {
  cleanup();
  document.head
    .querySelectorAll('meta[name="robots"], meta[name="description"], meta[property^="og:"]')
    .forEach((node) => node.remove());
});

describe('NotFoundPage', () => {
  it('marca la vista como noindex porque la SPA no devuelve 404 real', () => {
    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole('heading', { name: 'Esta página no existe' }),
    ).toBeTruthy();
    expect(
      document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute('content'),
    ).toBe('noindex,follow');
  });
});
