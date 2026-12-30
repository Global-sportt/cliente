/** @vitest-environment jsdom */
import {
  makeCases,
  makeCurrent,
  makeCurrent2,
  makeCurrent3,
  makeCurrent4,
  makeCurrent5,
  makeCurrent6,
  makeCurrent7,
  makeActiveCurrent,
  makeChangePasswordResponse,
  makeVenues,
  makeCurrent8,
  mockEstablishmentId,
  makeCurrent9,
  mockFill,
  mockFill2,
  mockFill3,
  mockFill4,
  makeInvalidPasswordError,
  mockFill5,
} from './mocks/OwnerPages.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const { makeOwnerUser } = await vi.hoisted(() => import('../../auth/mocks/users.mock'));

const owner = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const dashboard = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const venueContext = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const auth = vi.hoisted(() => ({
  user: makeOwnerUser(),
}));
const api = vi.hoisted(() => ({
  changePassword: vi.fn(),
  fetchEstablishment: vi.fn(),
  fetchPublicEstablishment: vi.fn(),
  createSpace: vi.fn(),
}));

vi.mock('../../../src/dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => owner.current }));
vi.mock('../../../src/dashboard/useOwnerDashboard', () => ({ useOwnerDashboard: () => dashboard.current }));
vi.mock('../../../src/dashboard/useVenueContext', () => ({ useVenueContext: () => venueContext.current }));
vi.mock('../../../src/auth/AuthProvider', () => ({
  useAuth: () => ({ user: auth.user }),
  useOptionalAuth: () => ({ status: initialStateData.status2, user: auth.user }),
}));
vi.mock('../../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/client')>();
  return { ...actual, changePassword: api.changePassword };
});
vi.mock('../../../src/api/establishments', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../src/api/establishments')>();
  return {
    ...actual,
    fetchEstablishment: api.fetchEstablishment,
    fetchPublicEstablishment: api.fetchPublicEstablishment,
    createSpace: api.createSpace,
  };
});

import { ApiError } from '../../../src/api/client';
import type { PublicEstablishmentProfile } from '../../../src/api/establishments';
import { CourtsPage } from '../../../src/pages/dashboard/CourtsPage';
import { EstablecimientosPage } from '../../../src/pages/dashboard/EstablecimientosPage';
import { SettingsPage } from '../../../src/pages/dashboard/SettingsPage';

afterEach(cleanup);

function renderPage(element: ReactElement) {
  render(
    <MemoryRouter initialEntries={makeCases()}>
      <QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>
    </MemoryRouter>,
  );
}

function createdSpace() {
  return {
    id: 'space-new',
    name: 'Cancha Nueva',
    slug: 'cancha-nueva',
    sport: 'padel',
    presentationImageUrl: null,
    slotMinutes: 60,
    bufferMinutes: 0,
    basePriceMinor: null,
    status: 'active',
    createdAt: '2026-12-29T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    operatingHours: [],
  };
}

describe('CourtsPage', () => {
  beforeEach(() => {
    owner.current = makeCurrent();
    api.fetchEstablishment.mockReset();
    api.fetchPublicEstablishment.mockReset();
    api.createSpace.mockReset();
    api.createSpace.mockResolvedValue(createdSpace());
  });

  it('lista las canchas con su estado y enlaces de sede', () => {
    renderPage(<CourtsPage />);

    expect(screen.getByRole('heading', { name: 'Mis Canchas' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Gestionar espacios' }).getAttribute('href')).toBe(
      '/panel/est-1/espacios',
    );
    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    expect(screen.getByText('Activa')).toBeTruthy();
    expect(screen.getByText('Cancha Sur')).toBeTruthy();
    expect(screen.getByText('Inactiva')).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Abrir sede' })).toHaveLength(2);
  });

  it('muestra carga, error y vacío', () => {
    owner.current = makeCurrent2();
    renderPage(<CourtsPage />);
    expect(screen.getByText('Cargando canchas…')).toBeTruthy();

    cleanup();
    owner.current = makeCurrent3();
    renderPage(<CourtsPage />);
    expect(screen.getByText('No pudimos cargar las canchas.')).toBeTruthy();

    cleanup();
    owner.current = makeCurrent4();
    renderPage(<CourtsPage />);
    expect(screen.getByText('Todavía no tienes canchas registradas.')).toBeTruthy();
  });

  it('espera la moneda de la sede antes de abrir el formulario de cancha', async () => {
    let resolveDetail: (value: Record<string, unknown>) => void = () => {};
    api.fetchEstablishment.mockReturnValue(
      new Promise((resolve) => {
        resolveDetail = resolve;
      }),
    );
    renderPage(<CourtsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Nueva cancha' }));
    expect(screen.getByText('Cargando la moneda de la sede…')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Nueva cancha' })).toBeNull();
    expect(api.fetchEstablishment).toHaveBeenCalledWith('est-1');

    resolveDetail({ ...makeActiveCurrent().detail, currency: 'USD' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Nueva cancha' })).toBeTruthy();
    });
    expect(screen.queryByText('Cargando la moneda de la sede…')).toBeNull();

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Dólares' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'Pádel' },
    });
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (USD)'), {
      target: { value: '12.50' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await waitFor(() => {
      expect(api.createSpace).toHaveBeenCalledWith(
        'est-1',
        expect.objectContaining({ basePriceMinor: 1250 }),
      );
    });
  });

  it('permite reintentar si no se pudo cargar la moneda de la sede', async () => {
    api.fetchEstablishment.mockRejectedValue(
      new ApiError(400, {
        status: 400,
        code: 'bad_request',
        message: 'boom',
      }),
    );
    renderPage(<CourtsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Nueva cancha' }));
    await waitFor(() => {
      expect(
        screen.getByText('No pudimos cargar la configuración de la sede.'),
      ).toBeTruthy();
    });
    expect(screen.queryByRole('heading', { name: 'Nueva cancha' })).toBeNull();

    api.fetchEstablishment.mockResolvedValue({
      ...makeActiveCurrent().detail,
      currency: 'KWD',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Nueva cancha' })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText('Nombre de la cancha'), {
      target: { value: 'Cancha Dinares' },
    });
    fireEvent.change(screen.getByLabelText('Deporte'), {
      target: { value: 'Pádel' },
    });
    fireEvent.change(screen.getByLabelText('Tarifa base por hora (KWD)'), {
      target: { value: '12.500' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear cancha' }));
    await waitFor(() => {
      expect(api.createSpace).toHaveBeenCalledWith(
        'est-1',
        expect.objectContaining({ basePriceMinor: 12500 }),
      );
    });
  });

  it('consulta el perfil público si la ficha interna responde 403', async () => {
    owner.current = {
      ...makeCurrent(),
      venues: [{ id: 'est-1', name: 'Sede Norte', slug: 'sede-norte' }],
    };
    api.fetchEstablishment.mockRejectedValue(
      new ApiError(403, { status: 403, code: 'forbidden', message: 'sin permiso' }),
    );
    api.fetchPublicEstablishment.mockResolvedValue({
      name: 'Sede Norte',
      slug: 'sede-norte',
      timezone: 'America/Bogota',
      currency: 'USD',
      address: null,
      city: null,
      contactPhone: null,
      contactEmail: null,
      cancellationPolicy: null,
      usagePolicy: null,
      rules: null,
    } satisfies PublicEstablishmentProfile);
    renderPage(<CourtsPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Nueva cancha' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Nueva cancha' })).toBeTruthy();
    });
    expect(api.fetchPublicEstablishment).toHaveBeenCalledWith('sede-norte');
    expect(screen.getByLabelText('Tarifa base por hora (USD)')).toBeTruthy();
  });
});

describe('EstablecimientosPage', () => {
  it('lista las sedes y la tarjeta para agregar otra', () => {
    dashboard.current = makeCurrent5();
    renderPage(<EstablecimientosPage />);

    expect(screen.getByText('Sede Norte')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Agregar establecimiento/ }).getAttribute('href'))
      .toBe('/crear-establecimiento');
    // La sede se edita desde el checklist: la tarjeta ya no es de demostración.
    expect(screen.getByRole('button', { name: 'Editar datos de la sede' })).toBeTruthy();
  });

  it('muestra carga y el caso sin sedes', () => {
    dashboard.current = makeCurrent6();
    renderPage(<EstablecimientosPage />);
    expect(screen.getByText('Cargando tus establecimientos…')).toBeTruthy();

    cleanup();
    dashboard.current = makeCurrent7();
    renderPage(<EstablecimientosPage />);
    expect(
      screen.getByText('Tu cuenta aún no administra establecimientos activos.'),
    ).toBeTruthy();
  });
});

describe('SettingsPage', () => {
  beforeEach(() => {
    venueContext.current = makeActiveCurrent();
    api.changePassword.mockReset();
    api.changePassword.mockResolvedValue(makeChangePasswordResponse());
  });

  function fill(current: string, next: string, confirm: string) {
    fireEvent.change(screen.getByLabelText('Contraseña actual'), {
      target: { value: current },
    });
    fireEvent.change(screen.getByLabelText('Contraseña nueva'), {
      target: { value: next },
    });
    fireEvent.change(screen.getByLabelText('Confirmar contraseña'), {
      target: { value: confirm },
    });
  }

  it('muestra los datos de la cuenta y de la sede', () => {
    renderPage(<SettingsPage />);

    expect(screen.getByLabelText('Nombre')).toHaveProperty('value', 'Ana Pérez');
    expect(screen.getByLabelText('Correo')).toHaveProperty('value', 'ana@mock.test');
    expect(screen.getByLabelText('Rol')).toHaveProperty('value', 'Propietario');
    expect(screen.getByLabelText('Sede')).toHaveProperty('value', 'Sede Norte');
    expect(screen.getByRole('link', { name: 'Administrar usuarios' }).getAttribute('href'))
      .toBe('/panel/equipo');
  });

  it('no usa el rol de dueño de otra sede para mostrar el acceso', () => {
    venueContext.current.venues = makeVenues();
    renderPage(<SettingsPage />);
    expect(screen.getByLabelText('Rol')).toHaveProperty('value', 'Staff');
    expect(screen.queryByRole('link', { name: 'Administrar usuarios' })).toBeNull();
  });

  it('muestra la identidad visual de la sede activa', () => {
    renderPage(<SettingsPage />);

    expect(screen.getByRole('heading', { name: 'Identidad visual' })).toBeTruthy();
    expect(
      (screen.getByLabelText('Color primario') as HTMLInputElement).value,
    ).toBe('#082b55');
    expect(screen.getByAltText('Logo actual de la sede').getAttribute('src')).toBe(
      'https://cdn.example.com/est-1/logo.png',
    );
    expect(screen.getByText('Marca por defecto')).toBeTruthy();
  });

  it('muestra carga, error y ausencia de sede para la identidad visual', () => {
    venueContext.current = makeCurrent8();
    renderPage(<SettingsPage />);
    expect(
      screen.getByText('Cargando la identidad visual de la sede…'),
    ).toBeTruthy();

    cleanup();
    venueContext.current = {
      venues: [],
      establishmentId: mockEstablishmentId,
      detail: undefined,
      detailPending: false,
      detailError: new Error('boom'),
    };
    renderPage(<SettingsPage />);
    expect(
      screen.getByText(/No pudimos cargar la identidad visual de la sede/),
    ).toBeTruthy();

    cleanup();
    venueContext.current = makeCurrent9();
    renderPage(<SettingsPage />);
    expect(
      screen.getByText('Sin sede activa: no hay identidad visual que editar.'),
    ).toBeTruthy();
  });

  it('valida la longitud y la confirmación de la contraseña', async () => {
    renderPage(<SettingsPage />);

    fill(mockFill, mockFill2, mockFill2);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(
      screen.getByText('La contraseña nueva debe tener al menos 12 caracteres.'),
    ).toBeTruthy();

    fill(mockFill, mockFill3, mockFill4);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(screen.getByText('La confirmación no coincide.')).toBeTruthy();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it('cambia la contraseña y limpia el formulario', async () => {
    renderPage(<SettingsPage />);

    fill(mockFill, mockFill3, mockFill3);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    await waitFor(() =>
      expect(api.changePassword).toHaveBeenCalledWith({
        currentPassword: 'actual-123',
        newPassword: 'frase-segura-123',
      }),
    );
    expect(await screen.findByText('Contraseña cambiada')).toBeTruthy();
    expect((screen.getByLabelText('Contraseña actual') as HTMLInputElement).value).toBe('');
  });

  it('muestra el error de la API', async () => {
    api.changePassword.mockRejectedValue(
      new ApiError(400, makeInvalidPasswordError()),
    );
    renderPage(<SettingsPage />);

    fill(mockFill5, mockFill3, mockFill3);
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText('La contraseña actual no es correcta')).toBeTruthy();
  });
});
