/** @vitest-environment jsdom */
import { venue, makeVenue, makeVenue2, makeVenue3, makeVenue4, makeVenue5 } from './mocks/VenueCard.mock';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import type { PublicVenueSummary } from '../../../src/api/geo';
import { VenueCard } from '../../../src/components/geo/VenueCard';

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
      venue(makeVenue()),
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
    renderCard(venue(makeVenue2()));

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
    renderCard(venue(makeVenue3()));

    expect(screen.getByText('Ciudad por confirmar')).toBeTruthy();
    expect(screen.queryByText('Calle 100')).toBeNull();
  });

  it('descarta URLs de imagen no seguras', () => {
    renderCard(venue(makeVenue4()));

    expect(document.querySelector('.geo-venue-photo')).toBeNull();
    expect(document.querySelector('.geo-venue-initials')).toBeTruthy();
  });

  it('si la foto no carga cae a las iniciales en vez de dejar el hueco', () => {
    renderCard(venue(makeVenue5()));

    fireEvent.error(document.querySelector('.geo-venue-photo')!);

    expect(document.querySelector('.geo-venue-photo')).toBeNull();
    expect(document.querySelector('.geo-venue-initials')?.textContent).toBe('SN');
  });
});
