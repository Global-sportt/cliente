/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const owner = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const dashboard = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const venueContext = vi.hoisted(() => ({ current: {} as Record<string, unknown> }));
const auth = vi.hoisted(() => ({
  user: { displayName: 'Ana Pérez', email: 'ana@mock.test' },
}));
const api = vi.hoisted(() => ({ changePassword: vi.fn() }));
const teamAccess = vi.hoisted(() => ({ allowed: true }));

vi.mock('../../auth/usePermissions', () => ({
  usePermissions: (id: string) => ({
    requirePermission: (code: string, options: { scope: string }) =>
      code === 'establishment:update' ||
      (teamAccess.allowed && id === 'est-1' && code === 'membership:read' && options.scope === 'tenant'),
  }),
}));

vi.mock('../../dashboard/useOwnerCourts', () => ({ useOwnerCourts: () => owner.current }));
vi.mock('../../dashboard/useOwnerDashboard', () => ({ useOwnerDashboard: () => dashboard.current }));
vi.mock('../../dashboard/useVenueContext', () => ({ useVenueContext: () => venueContext.current }));
vi.mock('../../auth/AuthProvider', () => ({
  useAuth: () => ({ user: auth.user }),
  useOptionalAuth: () => ({ status: 'authenticated', user: auth.user }),
}));
vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, changePassword: api.changePassword };
});

import { ApiError } from '../../api/client';
import { CourtsPage } from './CourtsPage';
import { EstablecimientosPage } from './EstablecimientosPage';
import { SettingsPage } from './SettingsPage';

afterEach(cleanup);

const court = (id: string, name: string, active: boolean, href?: string) => ({
  id,
  establishmentId: 'est-1',
  name,
  status: active ? 'active' : 'inactive',
  image: 'cancha.jpg',
  sport: 'padel',
  href,
});

function renderPage(element: ReactElement) {
  render(
    <MemoryRouter initialEntries={['/panel']}>
      <QueryClientProvider client={new QueryClient()}>{element}</QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('CourtsPage', () => {
  beforeEach(() => {
    owner.current = {
      courts: [
        court('c1', 'Cancha Norte', true, '/panel/est-1/espacios'),
        court('c2', 'Cancha Sur', false),
      ],
      courtsStatus: 'ready',
      venue: { id: 'est-1', name: 'Sede Norte' },
      venues: [
        { id: 'est-1', name: 'Sede Norte' },
        { id: 'est-2', name: 'Sede Sur' },
      ],
    };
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
    owner.current = { courts: [], courtsStatus: 'loading', venue: null, venues: [] };
    renderPage(<CourtsPage />);
    expect(screen.getByText('Cargando canchas…')).toBeTruthy();

    cleanup();
    owner.current = { courts: [], courtsStatus: 'error', venue: null, venues: [] };
    renderPage(<CourtsPage />);
    expect(screen.getByText('No pudimos cargar las canchas.')).toBeTruthy();

    cleanup();
    owner.current = { courts: [], courtsStatus: 'ready', venue: null, venues: [] };
    renderPage(<CourtsPage />);
    expect(screen.getByText('Todavía no tienes canchas registradas.')).toBeTruthy();
  });
});

describe('EstablecimientosPage', () => {
  it('lista las sedes y la tarjeta para agregar otra', () => {
    dashboard.current = {
      pending: false,
      hasVenues: true,
      venues: [
        {
          id: 'est-1',
          name: 'Sede Norte',
          slug: 'norte',
          active: true,
          href: '/panel/est-1/espacios',
          city: 'Barranquilla',
          courts: 3,
          reservations: 12,
          pending: false,
          failed: false,
        },
      ],
    };
    renderPage(<EstablecimientosPage />);

    expect(screen.getByText('Sede Norte')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Agregar establecimiento/ }).getAttribute('href'))
      .toBe('/crear-establecimiento');
    // La sede se edita desde el checklist: la tarjeta ya no es de demostración.
    expect(screen.getByRole('button', { name: 'Editar datos de la sede' })).toBeTruthy();
  });

  it('muestra carga y el caso sin sedes', () => {
    dashboard.current = { pending: true, hasVenues: false, venues: [] };
    renderPage(<EstablecimientosPage />);
    expect(screen.getByText('Cargando tus establecimientos…')).toBeTruthy();

    cleanup();
    dashboard.current = { pending: false, hasVenues: false, venues: [] };
    renderPage(<EstablecimientosPage />);
    expect(
      screen.getByText('Tu cuenta aún no administra establecimientos activos.'),
    ).toBeTruthy();
  });
});

describe('SettingsPage', () => {
  beforeEach(() => {
    teamAccess.allowed = true;
    venueContext.current = {
      venues: [
        { id: 'est-2', name: 'Sede Sur', groups: ['staff'] },
        { id: 'est-1', name: 'Sede Norte', groups: ['owner'] },
      ],
      establishmentId: 'est-1',
      detailPending: false,
      detailError: null,
      detail: {
        id: 'est-1',
        name: 'Sede Norte',
        slug: 'sede-norte',
        timezone: 'America/Bogota',
        currency: 'COP',
        status: 'active',
        logoUrl: 'https://cdn.example.com/est-1/logo.png',
        bannerUrl: null,
        primaryColor: '#082b55',
        secondaryColor: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    };
    api.changePassword.mockReset();
    api.changePassword.mockResolvedValue({ message: 'Contraseña cambiada' });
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

  it('oculta el acceso si el dueño no tiene permiso para consultar el equipo', () => {
    teamAccess.allowed = false;
    renderPage(<SettingsPage />);
    expect(screen.queryByRole('link', { name: 'Administrar usuarios' })).toBeNull();
  });

  it('no usa el rol de dueño de otra sede para mostrar el acceso', () => {
    venueContext.current.venues = [
      { id: 'est-2', name: 'Sede Sur', groups: ['owner'] },
      { id: 'est-1', name: 'Sede Norte', groups: ['staff'] },
    ];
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
    venueContext.current = {
      venues: [],
      establishmentId: null,
      detail: undefined,
      detailPending: true,
      detailError: null,
    };
    renderPage(<SettingsPage />);
    expect(
      screen.getByText('Cargando la identidad visual de la sede…'),
    ).toBeTruthy();

    cleanup();
    venueContext.current = {
      venues: [],
      establishmentId: 'est-1',
      detail: undefined,
      detailPending: false,
      detailError: new Error('boom'),
    };
    renderPage(<SettingsPage />);
    expect(
      screen.getByText(/No pudimos cargar la identidad visual de la sede/),
    ).toBeTruthy();

    cleanup();
    venueContext.current = {
      venues: [],
      establishmentId: null,
      detail: undefined,
      detailPending: false,
      detailError: null,
    };
    renderPage(<SettingsPage />);
    expect(
      screen.getByText('Sin sede activa: no hay identidad visual que editar.'),
    ).toBeTruthy();
  });

  it('valida la longitud y la confirmación de la contraseña', async () => {
    renderPage(<SettingsPage />);

    fill('actual-123', 'corta', 'corta');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(
      screen.getByText('La contraseña nueva debe tener al menos 12 caracteres.'),
    ).toBeTruthy();

    fill('actual-123', 'frase-segura-123', 'frase-segura-124');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
    expect(screen.getByText('La confirmación no coincide.')).toBeTruthy();
    expect(api.changePassword).not.toHaveBeenCalled();
  });

  it('cambia la contraseña y limpia el formulario', async () => {
    renderPage(<SettingsPage />);

    fill('actual-123', 'frase-segura-123', 'frase-segura-123');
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
      new ApiError(400, {
        status: 400,
        code: 'INVALID_PASSWORD',
        message: 'La contraseña actual no es correcta',
      }),
    );
    renderPage(<SettingsPage />);

    fill('mala', 'frase-segura-123', 'frase-segura-123');
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText('La contraseña actual no es correcta')).toBeTruthy();
  });
});
