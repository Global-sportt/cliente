/** @vitest-environment jsdom */
import { sampleData, limitError, makeSpaceSlugConflictError } from './mocks/PlanLimitNotice.mock';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import { PlanLimitNotice } from '../../src/components/PlanLimitNotice';

afterEach(cleanup);

describe('PlanLimitNotice', () => {
  it('muestra el cupo y el enlace para comparar planes', () => {
    render(
      <MemoryRouter>
        <PlanLimitNotice error={limitError(sampleData.spaces)} to="/panel/planes" />
      </MemoryRouter>,
    );

    expect(screen.getByRole('alert').textContent).toMatch(/1 cancha/);
    expect(
      screen.getByRole('link', { name: 'Ver planes' }).getAttribute('href'),
    ).toBe('/panel/planes');
  });

  it('no pinta nada para otro error', () => {
    const { container } = render(
      <MemoryRouter>
        <PlanLimitNotice
          error={new ApiError(409, makeSpaceSlugConflictError())}
        />
      </MemoryRouter>,
    );

    expect(container.firstChild).toBeNull();
  });
});
