/** @vitest-environment jsdom */
import { steps, makeActiveSteps, makeCardInput, makeCardInput2 } from './mocks/FirstAccessChecklist.mock';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FirstAccessChecklist } from '../../../src/components/dashboard/FirstAccessChecklist';

const full = steps(makeActiveSteps());

function renderCard(props: Partial<Parameters<typeof FirstAccessChecklist>[0]> = {}) {
  const onDismiss = vi.fn();
  const onRestore = vi.fn();
  render(
    <MemoryRouter>
      <FirstAccessChecklist
        steps={full}
        done={5}
        total={5}
        pending={false}
        failed={false}
        dismissed={false}
        onDismiss={onDismiss}
        onRestore={onRestore}
        {...props}
      />
    </MemoryRouter>,
  );
  return { onDismiss, onRestore };
}

describe('FirstAccessChecklist', () => {
  afterEach(cleanup);

  it('no ocupa espacio cuando todos los pasos están listos', () => {
    renderCard();

    expect(screen.queryByRole('region', { name: /Primeros pasos/ })).toBeNull();
  });

  it('lista los pasos pendientes con su enlace real', () => {
    renderCard({ done: 3, steps: full });

    const card = screen.getByRole('region', { name: /Primeros pasos de tu sede/ });
    expect(within(card).getByText('3 de 5 completados')).toBeTruthy();
    const link = within(card).getByRole('link', { name: 'Crea tu primera cancha' });
    expect(link.getAttribute('href')).toBe('/panel/est-1/espacios');
    expect(within(card).getAllByText('Listo')).toHaveLength(5);
  });

  it('omite la tarjeta y deja el enlace para volver a mostrarla', () => {
    const { onDismiss } = renderCard(makeCardInput());

    fireEvent.click(screen.getByRole('button', { name: 'Omitir' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('con la tarjeta omitida ofrece restaurarla', () => {
    const { onRestore } = renderCard(makeCardInput2());

    expect(screen.queryByRole('region', { name: /Primeros pasos/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Mostrar la guía/ }));

    expect(onRestore).toHaveBeenCalledTimes(1);
  });
});
