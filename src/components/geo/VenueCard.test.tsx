/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { PublicVenueSummary } from '../../api/geo';
import { VenueCard } from './VenueCard';

function venue(overrides: Partial<PublicVenueSummary> = {}): PublicVenueSummary {
  return {
    id: 'est-1',
    slug: 'sede-norte',
    name: 'Sede Norte',
    city: 'Bogotá',
    address: 'Calle 100',
    distanceKm: null,
    sports: ['futbol', 'padel'],
    photoUrl: null,
    logoUrl: null,
    primaryColor: null,
    secondaryColor: null,
    bannerUrl: null,
    ratingAverage: null,
    ratingCount: 0,
    ...overrides,
  };
}

function renderCard(entry: PublicVenueSummary) {
  return render(
    <MemoryRouter>
      <ul>
        <VenueCard venue={entry} />
      </ul>
    </MemoryRouter>,
  );
}

afterEach(cleanup);

describe('VenueCard', () => {
  it('usa la foto, el logo y la distancia que envía el servicio', () => {
    renderCard(
      venue({
        photoUrl: 'https://cdn.example/cancha.jpg',
        logoUrl: 'https://cdn.example/logo.png',
        distanceKm: 0.35,
      }),
    );

    const link = screen.getByRole('link', { name: 'Sede Norte, Bogotá' });
    expect(link.getAttribute('href')).toBe('/sedes/sede-norte');
    expect(
      document.querySelector('.geo-venue-photo')?.getAttribute('src'),
    ).toBe('https://cdn.example/cancha.jpg');
    expect(
      document.querySelector('.geo-venue-logo')?.getAttribute('src'),
    ).toBe('https://cdn.example/logo.png');
    expect(screen.getByText('A 350 m de ti')).toBeTruthy();
    expect(screen.getByText('Fútbol')).toBeTruthy();
    expect(screen.getByText('Pádel')).toBeTruthy();
  });

  it('usa el banner como imagen de respaldo cuando no hay foto', () => {
    renderCard(venue({ bannerUrl: 'https://cdn.example/banner.jpg' }));

    expect(
      document.querySelector('.geo-venue-photo')?.getAttribute('src'),
    ).toBe('https://cdn.example/banner.jpg');
    expect(document.querySelector('.geo-venue-initials')).toBeNull();
    expect(screen.queryByText(/de ti/)).toBeNull();
  });

  it('sin foto ni banner cae en las iniciales', () => {
    renderCard(venue());

    expect(document.querySelector('.geo-venue-initials')?.textContent).toBe('SN');
    expect(document.querySelector('.geo-venue-photo')).toBeNull();
  });

  it('no muestra dirección ni ciudad inventadas', () => {
    renderCard(venue({ city: null, address: null }));

    expect(screen.getByText('Ciudad por confirmar')).toBeTruthy();
    expect(screen.queryByText('Calle 100')).toBeNull();
  });

  it('descarta URLs de imagen no seguras', () => {
    renderCard(venue({ photoUrl: 'javascript:alert(1)' }));

    expect(document.querySelector('.geo-venue-photo')).toBeNull();
    expect(document.querySelector('.geo-venue-initials')).toBeTruthy();
  });

  it('si la foto no carga cae a las iniciales en vez de dejar el hueco', () => {
    renderCard(venue({ photoUrl: 'https://cdn.example/rota.jpg' }));

    fireEvent.error(document.querySelector('.geo-venue-photo')!);

    expect(document.querySelector('.geo-venue-photo')).toBeNull();
    expect(document.querySelector('.geo-venue-initials')?.textContent).toBe('SN');
  });
});
