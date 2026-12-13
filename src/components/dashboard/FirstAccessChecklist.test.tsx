/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildFirstAccessChecklist } from '../../dashboard/firstAccessChecklist';
import { FirstAccessChecklist } from './FirstAccessChecklist';

function steps(overrides: Parameters<typeof buildFirstAccessChecklist>[0]) {
  return buildFirstAccessChecklist(overrides);
}

const full = steps({
  establishmentId: 'est-1',
  establishment: {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    status: 'active',
    address: 'Calle 1',
    city: 'Cali',
    contactPhone: '3001234567',
    transferKey: 'llave-1',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  spaces: [
    {
      id: 'court-1',
      name: 'Cancha 1',
      slug: 'cancha-1',
      sport: 'futbol',
      presentationImageUrl: null,
      slotMinutes: 60,
      bufferMinutes: 0,
      basePriceMinor: '90000',
      status: 'active',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
    },
  ],
});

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
    const { onDismiss } = renderCard({ done: 2 });

    fireEvent.click(screen.getByRole('button', { name: 'Omitir' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('con la tarjeta omitida ofrece restaurarla', () => {
    const { onRestore } = renderCard({ dismissed: true });

    expect(screen.queryByRole('region', { name: /Primeros pasos/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Mostrar la guía/ }));

    expect(onRestore).toHaveBeenCalledTimes(1);
  });
});
