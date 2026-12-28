/** @vitest-environment jsdom */
import {
  TIME_ZONE,
  PROFILE,
  mockFallbackNationalId,
  mockFallbackName,
  makeCardInput,
  makeCardInput2,
} from './mocks/CustomerProfileCard.mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { dateInTimeZone } from '../../../src/dashboard/venueTime';
import { CustomerProfileCard } from '../../../src/components/dashboard/CustomerProfileCard';

function renderCard(overrides: Partial<Parameters<typeof CustomerProfileCard>[0]> = {}) {
  const onRetry = vi.fn();
  render(
    <CustomerProfileCard
      fallbackNationalId={mockFallbackNationalId}
      fallbackName={mockFallbackName}
      profile={PROFILE}
      loading={false}
      error={null}
      timeZone={TIME_ZONE}
      onRetry={onRetry}
      {...overrides}
    />,
  );
  return { onRetry };
}

afterEach(cleanup);

describe('CustomerProfileCard · ficha del cliente para la sede', () => {
  it('muestra la edad cumplida a partir de la fecha de nacimiento', () => {
    renderCard();

    const years = Number(dateInTimeZone(TIME_ZONE).slice(0, 4)) - 1990;
    expect(screen.getByText(`${years} años`)).toBeTruthy();
  });

  it('deja la edad sin registrar cuando el contrato no trae la fecha', () => {
    renderCard(makeCardInput());

    expect(screen.getByText('Edad cumplida')).toBeTruthy();
    expect(screen.getByText('Sin registrar')).toBeTruthy();
  });

  it('usa la foto que el cliente cargó en su perfil', () => {
    renderCard();

    const image = screen.getByAltText('Foto de Ana Pérez') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('https://cdn.mock/ana.png');
  });

  it('la sede no puede editar la foto ni la edad del cliente', () => {
    renderCard();

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('spinbutton')).toBeNull();
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /foto|editar|guardar|cambiar/i })).toBeNull();
    expect(
      screen.getByText(/La foto y los datos personales los administra el cliente/),
    ).toBeTruthy();
  });

  it('conserva la cédula de respaldo cuando el perfil no la trae', () => {
    renderCard(makeCardInput2());

    expect(screen.getByText('999')).toBeTruthy();
  });

  it('muestra el error y permite reintentar', () => {
    const { onRetry } = renderCard({ error: new Error('Sin permiso') });

    expect(screen.getByRole('alert').textContent).toContain('Sin permiso');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
