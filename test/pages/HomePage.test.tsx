/** @vitest-environment jsdom */
import {
  sampleData,
  makeCases,
  makeFile,
  makeActiveUser,
  makeLogoutAllResponse,
  mockReplaceAvatarResponse,
  makeMyProfileResponse,
  mockBirthDate,
  makeUploadsNotConfiguredError,
  makeTuFechaDeNacimientoInput,
  makeTuFechaDeNacimientoInput2,
  makeValidationErrorError,
  makeValidationErrorError2,
} from './mocks/HomePage.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../src/api/client';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const { makeProfileUser } = await vi.hoisted(() => import('../auth/mocks/users.mock'));

const auth = vi.hoisted(() => ({
  status: initialStateData.status,
  user: makeProfileUser(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  refreshUser: vi.fn(),
}));
const api = vi.hoisted(() => ({ fetchMe: vi.fn() }));
const profileApi = vi.hoisted(() => ({
  replaceAvatar: vi.fn(),
  updateMyProfile: vi.fn(),
}));

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: auth.status,
    user: auth.user,
    logout: auth.logout,
    logoutAll: auth.logoutAll,
    refreshUser: auth.refreshUser,
  }),
}));

vi.mock('../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/client')>();
  return { ...actual, fetchMe: api.fetchMe };
});

vi.mock('../../src/api/profile', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/profile')>();
  return {
    ...actual,
    replaceAvatar: profileApi.replaceAvatar,
    updateMyProfile: profileApi.updateMyProfile,
  };
});

import { HomePage } from '../../src/pages/HomePage';

afterEach(cleanup);

function renderPage() {
  render(
    <MemoryRouter initialEntries={makeCases()}>
      <QueryClientProvider client={new QueryClient()}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/login" element={<p>página de login</p>} />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function imageFile(type = 'image/png'): File {
  const file = new File(makeFile(), 'foto.png', { type });
  return file;
}

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.status = 'authenticated';
    auth.user = makeActiveUser();
    api.fetchMe.mockResolvedValue(auth.user);
    auth.logout.mockResolvedValue(undefined);
    auth.logoutAll.mockResolvedValue(makeLogoutAllResponse());
    auth.refreshUser.mockResolvedValue(auth.user);
    profileApi.replaceAvatar.mockResolvedValue(mockReplaceAvatarResponse);
    profileApi.updateMyProfile.mockResolvedValue(makeMyProfileResponse());
  });

  it('pinta el perfil y el estado de verificación', () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Hola, Ana.' })).toBeTruthy();
    expect(screen.getByText('ana@mock.test')).toBeTruthy();
    expect(screen.getByText('Verificado')).toBeTruthy();
    expect(screen.getAllByText('Ana Pérez').length).toBeGreaterThan(0);
    expect(screen.getByText('es-CO')).toBeTruthy();
    expect(screen.getByText('Sesión protegida')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver al panel' }).getAttribute('href')).toBe(
      '/panel',
    );
  });

  it('cierra la sesión y navega al login', async () => {
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    await waitFor(() => expect(auth.logout).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('página de login')).toBeTruthy();
  });

  it('pide confirmación antes de cerrar todas las sesiones', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false);
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar todas las sesiones' }));

    expect(confirm).toHaveBeenCalled();
    expect(auth.logoutAll).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar todas las sesiones' }));

    await waitFor(() => expect(auth.logoutAll).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('página de login')).toBeTruthy();
    confirm.mockRestore();
  });

  it('muestra el error si falla el cierre de sesión', async () => {
    auth.logout.mockRejectedValue(new Error('No se pudo cerrar'));
    renderPage();

    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));

    expect(await screen.findByText('No se pudo cerrar')).toBeTruthy();
  });

  it('usa la foto de perfil cuando existe', () => {
    auth.user = { ...auth.user, avatarUrl: mockReplaceAvatarResponse };
    api.fetchMe.mockResolvedValue(auth.user);
    renderPage();

    const image = document.querySelector('.avatar') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('https://cdn.mock/ana.png');
  });

  it('muestra la edad cumplida cuando la cuenta trae la fecha de nacimiento', () => {
    auth.user = { ...auth.user, birthDate: mockBirthDate };
    api.fetchMe.mockResolvedValue(auth.user);
    renderPage();

    expect(screen.getByText('1 ene 1990')).toBeTruthy();
    const age = screen.getByText(/^\d+ años$/);
    expect(Number(age.textContent?.split(' ')[0])).toBeGreaterThanOrEqual(35);
  });

  it('deja la edad sin registrar cuando el contrato no trae la fecha', () => {
    renderPage();

    expect(screen.getByText('Fecha de nacimiento')).toBeTruthy();
    expect(screen.getByText('Edad cumplida')).toBeTruthy();
    // Dos campos sin dato: la fecha y la edad cumplida.
    expect(screen.getAllByText('Sin registrar')).toHaveLength(2);
  });

  it('reemplaza la foto del cliente y refresca la sesión', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Cambiar foto'), {
      target: { files: [imageFile()] },
    });

    await waitFor(() =>
      expect(profileApi.replaceAvatar).toHaveBeenCalledTimes(1),
    );
    expect(profileApi.replaceAvatar.mock.calls[0][0]).toBeInstanceOf(File);
    expect(auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText('Foto actualizada. La sede ya la ve en tu ficha.'),
    ).toBeTruthy();
    const image = document.querySelector('.profile-photo-image') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('https://cdn.mock/ana.png');
  });

  it('rechaza un archivo que no es imagen sin llamar a la API', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Cambiar foto'), {
      target: { files: [imageFile(sampleData.applicationPdf)] },
    });

    expect(await screen.findByText('Usa una imagen PNG, JPG o WebP.')).toBeTruthy();
    expect(profileApi.replaceAvatar).not.toHaveBeenCalled();
  });

  it('muestra el error cuando la subida falla', async () => {
    profileApi.replaceAvatar.mockRejectedValue(
      new ApiError(503, makeUploadsNotConfiguredError()),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Cambiar foto'), {
      target: { files: [imageFile()] },
    });

    expect(
      await screen.findByText('La carga de imágenes no está configurada.'),
    ).toBeTruthy();
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });

  it('guarda la fecha de nacimiento y refresca la sesión', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Tu fecha de nacimiento'), makeTuFechaDeNacimientoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));

    await waitFor(() =>
      expect(profileApi.updateMyProfile).toHaveBeenCalledWith({
        birthDate: '1995-04-23',
      }),
    );
    expect(await screen.findByText('Fecha guardada.')).toBeTruthy();
    expect(screen.getByText('23 abr 1995')).toBeTruthy();
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalledTimes(1));
  });

  it('no manda una fecha futura: la valida antes del PATCH', async () => {
    renderPage();

    fireEvent.change(screen.getByLabelText('Tu fecha de nacimiento'), makeTuFechaDeNacimientoInput2());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));

    expect(
      await screen.findByText('La fecha debe ser anterior a hoy.'),
    ).toBeTruthy();
    expect(profileApi.updateMyProfile).not.toHaveBeenCalled();
  });

  it('presenta los motivos y el trace id cuando el API rechaza el perfil', async () => {
    auth.user = { ...auth.user, birthDate: mockBirthDate };
    api.fetchMe.mockResolvedValue(auth.user);
    profileApi.updateMyProfile.mockRejectedValue(
      new ApiError(400, makeValidationErrorError()),
    );
    renderPage();

    fireEvent.change(screen.getByLabelText('Tu fecha de nacimiento'), makeTuFechaDeNacimientoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));

    expect(await screen.findByText('birthDate no es válida.')).toBeTruthy();
    expect(
      screen.getByText('La fecha debe tener formato YYYY-MM-DD.'),
    ).toBeTruthy();
    expect(screen.getByText('trace-perfil-1')).toBeTruthy();
    expect(screen.getByText('1 ene 1990')).toBeTruthy();
    expect(screen.queryByText('23 abr 1995')).toBeNull();
  });

  it('conserva la fecha anterior si la API rechaza el cambio', async () => {
    auth.user = { ...auth.user, birthDate: mockBirthDate };
    api.fetchMe.mockResolvedValue(auth.user);
    profileApi.updateMyProfile.mockRejectedValue(
      new ApiError(400, makeValidationErrorError2()),
    );
    renderPage();

    expect(screen.getByText('1 ene 1990')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Tu fecha de nacimiento'), makeTuFechaDeNacimientoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));

    expect(
      await screen.findByText('birthDate debe ser una fecha pasada.'),
    ).toBeTruthy();
    // La ficha sigue mostrando el valor anterior, no el rechazado.
    expect(screen.getByText('1 ene 1990')).toBeTruthy();
    expect(screen.queryByText('23 abr 1995')).toBeNull();
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });
});
