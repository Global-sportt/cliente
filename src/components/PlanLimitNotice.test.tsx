/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import { PlanLimitNotice } from './PlanLimitNotice';

afterEach(cleanup);

function limitError(limit: 'spaces' | 'establishments') {
  return new ApiError(409, {
    status: 409,
    code: 'PLAN_LIMIT_REACHED',
    message: 'límite',
    details: { limit, planId: 'free', max: 1, current: 1 },
  });
}

describe('PlanLimitNotice', () => {
  it('muestra el cupo y el enlace para comparar planes', () => {
    render(
      <MemoryRouter>
        <PlanLimitNotice error={limitError('spaces')} to="/panel/planes" />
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
          error={new ApiError(409, {
            status: 409,
            code: 'SPACE_SLUG_CONFLICT',
            message: 'slug repetido',
          })}
        />
      </MemoryRouter>,
    );

    expect(container.firstChild).toBeNull();
  });
});
