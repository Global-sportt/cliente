/** @vitest-environment jsdom */
import {
  venueDetail,
  pendingBooking,
  makeVenueRoute,
  makeEmptyReviewList,
  makeIneligibleReviewer,
  mockAppStoreUrl,
  makeAuthenticatedState,
  makeEstablishmentNotFoundError,
  makeMissingVenueFields,
  makeRatingSummary,
  makePublicReviews,
  makeNewReviewer,
  makePublishedReview,
  makeEligibleReviewer,
} from './mocks/VenueDetailPage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';

import { VenueDetailPage } from '../../src/pages/VenueDetailPage';

const api = vi.hoisted(() => ({
  fetchPublicVenue: vi.fn(),
  findVenuePaymentBooking: vi.fn(),
  fetchVenueReviews: vi.fn(),
  fetchMyVenueReview: vi.fn(),
  saveVenueReview: vi.fn(),
  auth: { state: null as null | { status: 'authenticated' } },
}));

vi.mock('../../src/api/geo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/geo')>();
  return { ...actual, fetchPublicVenue: api.fetchPublicVenue };
});

vi.mock('../../src/api/myPendingBooking', () => ({
  findVenuePaymentBooking: api.findVenuePaymentBooking,
}));

vi.mock('../../src/api/reviews', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/reviews')>();
  return {
    ...actual,
    fetchVenueReviews: api.fetchVenueReviews,
    fetchMyVenueReview: api.fetchMyVenueReview,
    saveVenueReview: api.saveVenueReview,
  };
});

vi.mock('../../src/auth/AuthProvider', () => ({
  useOptionalAuth: () => api.auth.state,
}));

function renderDetail() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });

  return render(
    <MemoryRouter initialEntries={makeVenueRoute()}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route path="/sedes/:slug" element={<VenueDetailPage />} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  api.auth.state = null;
  api.findVenuePaymentBooking.mockResolvedValue(null);
  api.fetchVenueReviews.mockResolvedValue(makeEmptyReviewList());
  api.fetchMyVenueReview.mockResolvedValue(makeIneligibleReviewer());
  vi.stubEnv('VITE_APP_IOS_URL', '');
  vi.stubEnv('VITE_APP_ANDROID_URL', '');
  vi.stubEnv('VITE_APP_WEB_URL', '');
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe('VenueDetailPage', () => {
  it('muestra ficha pública con horarios, fotos, mapa y respaldo de marca', async () => {
    api.fetchPublicVenue.mockResolvedValue(venueDetail());

    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.getByText('Bogotá · Calle 100 # 15-20')).toBeTruthy();
    expect(screen.getByText('Lunes')).toBeTruthy();
    expect(screen.getByText('06:00–12:00')).toBeTruthy();
    expect(screen.getByText('Cancha principal · Fútbol')).toBeTruthy();
    expect(screen.getByAltText('Sede Norte — foto 1')).toBeTruthy();
    expect(
      screen.getByTitle('Ubicación de Sede Norte en el mapa'),
    ).toBeTruthy();
    expect(screen.getAllByAltText('Global Sport')).toHaveLength(2);
    expect(
      screen.getAllByRole('link', { name: 'Reservar en la app' }),
    ).toHaveLength(1);
  });

  it('ofrece la descarga configurable de las tiendas y «Próximamente» sin URL', async () => {
    api.fetchPublicVenue.mockResolvedValue(venueDetail());

    renderDetail();

    expect(
      await screen.findByRole('heading', { name: 'Descarga la app' }),
    ).toBeTruthy();
    expect(screen.getAllByText('Próximamente')).toHaveLength(3);
  });

  it('enlaza solo la tienda que tiene URL publicada', async () => {
    vi.stubEnv('VITE_APP_IOS_URL', mockAppStoreUrl);
    api.fetchPublicVenue.mockResolvedValue(venueDetail());

    renderDetail();

    const link = await screen.findByRole('link', {
      name: /Descargar para iOS/,
    });
    expect(link.getAttribute('href')).toBe('https://apps.apple.com/app/id1');
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.getAllByText('Próximamente')).toHaveLength(2);
  });

  it('sin sesión no ofrece enlace de pago ni consulta reservas', async () => {
    api.fetchPublicVenue.mockResolvedValue(venueDetail());

    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
    expect(api.findVenuePaymentBooking).not.toHaveBeenCalled();
  });

  it('con sesión y reserva pendiente en la sede enlaza al pago sin datos privados', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchPublicVenue.mockResolvedValue(venueDetail());
    api.findVenuePaymentBooking.mockResolvedValue(pendingBooking());

    renderDetail();

    const link = await screen.findByRole('link', { name: 'Pagar mi reserva' });
    expect(link.getAttribute('href')).toBe('/pagar/reserva/booking-uuid');
    expect(api.findVenuePaymentBooking).toHaveBeenCalledWith('est-1');
    expect(screen.queryByText(/PRIVADO-123/)).toBeNull();
    expect(screen.queryByText(/1200,00/)).toBeNull();
  });

  it('con sesión pero sin reserva pendiente no hay enlace de pago', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchPublicVenue.mockResolvedValue(venueDetail());
    api.findVenuePaymentBooking.mockResolvedValue(null);

    renderDetail();

    expect(await screen.findByRole('heading', { name: 'Sede Norte' })).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Pagar mi reserva' })).toBeNull();
  });

  it('renderiza 404 cuando la sede no existe o está inactiva', async () => {
    api.fetchPublicVenue.mockRejectedValue(
      new ApiError(404, makeEstablishmentNotFoundError()),
    );

    renderDetail();

    expect(
      await screen.findByRole('heading', { name: 'No encontramos esta sede' }),
    ).toBeTruthy();
    expect(screen.getByText('Ver todas las sedes')).toBeTruthy();
  });

  it('no renderiza mapa cuando el servicio no tiene coordenadas vigentes', async () => {
    api.fetchPublicVenue.mockResolvedValue(
      venueDetail(makeMissingVenueFields()),
    );

    renderDetail();

    expect(
      await screen.findByText(
        'Esta sede todavía no tiene coordenadas públicas para mostrar el mapa.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Horarios por confirmar.')).toBeTruthy();
  });

  it('muestra el promedio de estrellas y las reseñas públicas de la sede', async () => {
    api.fetchPublicVenue.mockResolvedValue(
      venueDetail(makeRatingSummary()),
    );
    api.fetchVenueReviews.mockResolvedValue(makePublicReviews());

    renderDetail();

    expect(
      await screen.findByRole('heading', { name: 'Reseñas' }),
    ).toBeTruthy();
    expect(await screen.findByText('Canchas impecables')).toBeTruthy();
    expect(screen.getByText('Ana R.')).toBeTruthy();
    // El promedio se pinta en la cabecera y en el resumen de la sección.
    expect(
      screen.getAllByRole('img', { name: '4.3 de 5 estrellas, 2 reseñas' }),
    ).toHaveLength(2);
    expect(
      screen.getByRole('img', { name: '5.0 de 5 estrellas' }),
    ).toBeTruthy();
  });

  it('sin sesión invita a iniciar sesión y no consulta la reseña propia', async () => {
    api.fetchPublicVenue.mockResolvedValue(venueDetail());

    renderDetail();

    expect(
      await screen.findByText(/Inicia sesión/),
    ).toBeTruthy();
    expect(api.fetchMyVenueReview).not.toHaveBeenCalled();
  });

  it('mantiene la ficha y la confirmación si falla la actualización del promedio', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchPublicVenue.mockResolvedValueOnce(venueDetail()).mockRejectedValue(new Error('sin red'));
    api.fetchMyVenueReview.mockResolvedValue(makeNewReviewer());
    api.saveVenueReview.mockResolvedValue(makePublishedReview());
    renderDetail();
    fireEvent.click(await screen.findByRole('button',{name:'Calificar con 5 estrellas'}));
    fireEvent.click(screen.getByText('Publicar reseña'));
    await screen.findByText(/quedó publicada/);
    const retry = await screen.findByText('Reintentar actualización', {}, { timeout: 4000 });
    api.fetchPublicVenue.mockResolvedValue(venueDetail());
    fireEvent.click(retry);
    await waitFor(() => expect(screen.queryByText('Reintentar actualización')).toBeNull());
    expect(screen.getByRole('heading',{name:'Sede Norte'})).toBeTruthy();
    expect(screen.getByText(/quedó publicada/)).toBeTruthy();
    expect(api.saveVenueReview).toHaveBeenCalledTimes(1);
  });

  it('con sesión y reserva completada ofrece el formulario de calificación', async () => {
    api.auth.state = makeAuthenticatedState();
    api.fetchPublicVenue.mockResolvedValue(venueDetail());
    api.fetchMyVenueReview.mockResolvedValue(makeEligibleReviewer());

    renderDetail();

    expect(
      await screen.findByRole('button', { name: 'Calificar con 5 estrellas' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Publicar reseña' }),
    ).toBeTruthy();
    expect(api.fetchMyVenueReview).toHaveBeenCalledWith('est-1');
  });
});
