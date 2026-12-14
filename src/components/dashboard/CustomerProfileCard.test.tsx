/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CustomerProfile } from '../../api/credits';
import { dateInTimeZone } from '../../dashboard/venueTime';
import { CustomerProfileCard } from './CustomerProfileCard';

const TIME_ZONE = 'America/Bogota';

const PROFILE: CustomerProfile = {
  id: 'c-1',
  displayName: 'Ana Pérez',
  email: 'ana@mock.test',
  phone: '3001234567',
  nationalId: '1012345678',
  birthDate: '1990-01-01',
  photoUrl: 'https://cdn.mock/ana.png',
};

function renderCard(overrides: Partial<Parameters<typeof CustomerProfileCard>[0]> = {}) {
  const onRetry = vi.fn();
  render(
    <CustomerProfileCard
      fallbackNationalId="999"
      fallbackName="Sin nombre"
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
    renderCard({ profile: { ...PROFILE, birthDate: null } });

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
    renderCard({ profile: { ...PROFILE, nationalId: null } });

    expect(screen.getByText('999')).toBeTruthy();
  });

  it('muestra el error y permite reintentar', () => {
    const { onRetry } = renderCard({ error: new Error('Sin permiso') });

    expect(screen.getByRole('alert').textContent).toContain('Sin permiso');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
