/** @vitest-environment jsdom */
import {
  sampleData,
  mockSetItem,
  mockEmail,
  makeRouteInput,
  makeContrasenaInput,
  makeInvalidCredentialsError,
  makeCorreoElectronicoInput,
  mockId,
  makeCases,
  makeCases2,
  makeCases3,
  makeCases4,
  makeCases5,
  makeCases6,
  makeCases7,
  makeInput,
  makeResidenceCitiesResponse,
  makeInput2,
  makeKeyDown,
  makeKeyDown2,
  makeInput3,
  makeLength,
  makeInput4,
  makeKeyDown3,
  makeRegisterResponse,
  makeInput5,
  makeRegisterResponse2,
  makeEmailTakenError,
  makeHttp200Response,
  makeTimeoutError,
  makeForgotPasswordResponse,
  makeInternalError,
  makeResetPasswordResponse,
  makeRepiteLaContrasenaInput,
  makeTokenInvalidError,
} from './mocks/authPages.mock';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const { initialStateData } = await vi.hoisted(() => import('./mocks/initialState.mock'));

const auth = vi.hoisted(() => ({
  status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading',
  login: vi.fn(),
  logout: vi.fn(),
}));
const api = vi.hoisted(() => ({
  fetchResidenceCities: vi.fn(),
  register: vi.fn(),
  forgotPassword: vi.fn(),
  resetPassword: vi.fn(),
  verifyEmail: vi.fn(),
}));

vi.mock('../../src/auth/AuthProvider', () => ({
  useAuth: () => ({
    status: auth.status,
    login: auth.login,
    logout: auth.logout,
  }),
}));
vi.mock('../../src/auth/useMemberships', () => ({
  useMemberships: () => ({ memberships: [{ status: initialStateData.status3, groups: ['player'] }], isLoading: false }),
}));

vi.mock('../../src/api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/client')>();
  return {
    ...actual,
    fetchResidenceCities: api.fetchResidenceCities,
    register: api.register,
    forgotPassword: api.forgotPassword,
    resetPassword: api.resetPassword,
    verifyEmail: api.verifyEmail,
  };
});

vi.mock('../../src/components/GoogleButton', () => ({ GoogleButton: () => null }));
vi.mock('../../src/components/ProviderDivider', () => ({ ProviderDivider: () => null }));

import { ApiError } from '../../src/api/client';
import { installTransport } from '../api/mocks/testTransport.mock';
import { ForgotPasswordPage } from '../../src/pages/ForgotPasswordPage';
import { LoginPage } from '../../src/pages/LoginPage';
import { RegisterPage } from '../../src/pages/RegisterPage';
import { ResetPasswordPage } from '../../src/pages/ResetPasswordPage';
import { VerifyEmailPage } from '../../src/pages/VerifyEmailPage';

const memoryStore = new Map<string, string>();
const memoryStorage = {
  getItem: (key: string) => memoryStore.get(key) ?? null,
  setItem: (key: string, value: string) => {
    memoryStore.set(key, String(value));
  },
  removeItem: (key: string) => {
    memoryStore.delete(key);
  },
  clear: () => memoryStore.clear(),
} as Storage;

afterEach(() => {
  cleanup();
  memoryStore.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function renderRoute(
  element: ReactElement,
  path: string,
  initialEntry?: string,
  state?: unknown,
) {
  const [pathname, search] = (initialEntry ?? path).split('?');
  const entry = { pathname, search: search ? `?${search}` : '', state };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path={path} element={element} />
          <Route path="/" element={<p>inicio de la cuenta</p>} />
          <Route path="/panel/est-1/espacios" element={<p>panel destino</p>} />
          <Route path="/login" element={<p>página de login</p>} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_ROUTES_UNPROTECTED', '0');
    auth.status = 'anonymous';
    auth.login.mockReset();
    auth.login.mockResolvedValue(undefined);
  });

  it('valida correo y contraseña antes de enviar', async () => {
    renderRoute(<LoginPage />, sampleData.loginRoute);

    fireEvent.click(screen.getByRole('button', { name: /Iniciar sesión/ }));

    expect(await screen.findByText('Ingresa tu correo.')).toBeTruthy();
    expect(screen.getByText('Ingresa tu contraseña.')).toBeTruthy();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('inicia sesión, recuerda el correo y navega al destino', async () => {
    auth.login.mockImplementation(async () => { auth.status = 'authenticated'; });
    vi.stubGlobal('localStorage', memoryStorage);
    memoryStorage.setItem(mockSetItem, mockEmail);
    renderRoute(
      <LoginPage />,
      sampleData.loginRoute,
      sampleData.loginRoute,
      makeRouteInput(),
    );

    const email = screen.getByLabelText('Correo electrónico') as HTMLInputElement;
    expect(email.value).toBe('ana@mock.test');
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(true);

    fireEvent.change(screen.getByLabelText('Contraseña'), makeContrasenaInput());
    fireEvent.click(screen.getByRole('button', { name: /Iniciar sesión/ }));

    await waitFor(() =>
      expect(auth.login).toHaveBeenCalledWith('ana@mock.test', 'frase-segura-123'),
    );
    expect(await screen.findByText('panel destino')).toBeTruthy();
    expect(memoryStorage.getItem('globalsport.email')).toBe('ana@mock.test');
  });

  it('muestra el error de la API al fallar el login', async () => {
    auth.login.mockRejectedValue(
      new ApiError(401, makeInvalidCredentialsError()),
    );
    renderRoute(<LoginPage />, sampleData.loginRoute);

    fireEvent.change(screen.getByLabelText('Correo electrónico'), makeCorreoElectronicoInput());
    fireEvent.change(screen.getByLabelText('Contraseña'), makeContrasenaInput());
    fireEvent.click(screen.getByRole('button', { name: /Iniciar sesión/ }));

    expect(await screen.findByText('Correo o contraseña incorrectos')).toBeTruthy();
  });

  it('alterna la visibilidad de la contraseña', () => {
    renderRoute(<LoginPage />, sampleData.loginRoute);

    const password = screen.getByLabelText('Contraseña') as HTMLInputElement;
    expect(password.type).toBe('password');

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));

    expect(password.type).toBe('text');
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toBeTruthy();
  });

  it('con sesión activa redirige al inicio', async () => {
    auth.status = 'authenticated';
    renderRoute(<LoginPage />, sampleData.loginRoute);

    expect(await screen.findByText('inicio de la cuenta')).toBeTruthy();
  });
});

async function fillRegistration(password = mockId, confirmPassword = password) {
  for (const [label, value] of [
    makeCases(),
    makeCases2(),
    makeCases3(),
    makeCases4(),
    makeCases5(),
    makeCases6(),
    makeCases7(),
    [/^Contraseña/, password],
    [/^Confirmar contraseña/, confirmPassword],
  ] as const) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  const city = screen.getByLabelText(/^Ciudad de residencia/);
  await waitFor(() => expect(city.hasAttribute('disabled')).toBe(false));
  fireEvent.change(city, makeInput());
  fireEvent.click(screen.getByRole('option', { name: /Bogotá · Bogotá/ }));
}

describe('RegisterPage', () => {
  beforeEach(() => {
    auth.status = 'anonymous';
    api.register.mockReset();
    api.fetchResidenceCities.mockResolvedValue(makeResidenceCitiesResponse());
  });

  it('distingue homónimos por teclado y descarta la selección al editar', async () => {
    renderRoute(<RegisterPage />, sampleData.registroRoute);
    await fillRegistration();
    const input = screen.getByLabelText(/^Ciudad de residencia/) as HTMLInputElement;
    fireEvent.change(input, makeInput2());
    expect(screen.getAllByRole('option', { name: /^La Unión/ })).toHaveLength(2);
    fireEvent.keyDown(input, makeKeyDown());
    fireEvent.keyDown(input, makeKeyDown2());
    expect(input.value).toBe('La Unión · Antioquia');
    fireEvent.change(input, makeInput3());
    expect(screen.getByText(/Sin coincidencias/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    expect(await screen.findByText('Selecciona una ciudad de la lista.')).toBeTruthy();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('muestra el catálogo por bloques y busca también en los municipios aún no visibles', async () => {
    api.fetchResidenceCities.mockResolvedValueOnce(Array.from(makeLength(), (_, i) => ({
      code: String(10000 + i), name: `Ciudad ${i}`, department: sampleData.department,
    })));
    renderRoute(<RegisterPage />, sampleData.registroRoute);
    const input = screen.getByLabelText(/^Ciudad de residencia/) as HTMLInputElement;
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.focus(input);
    const list = screen.getByRole('listbox');
    const count = within(list).getAllByRole('option').length;
    expect(count).toBeLessThan(100);
    fireEvent.scroll(list);
    expect(within(list).getAllByRole('option').length).toBeGreaterThan(count);
    fireEvent.change(input, makeInput4());
    fireEvent.keyDown(input, makeKeyDown2());
    expect(input.value).toBe('Ciudad 99 · Nariño');
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(input);
    fireEvent.keyDown(input, makeKeyDown3());
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('envía el código del municipio escogido aun cuando hay dos con el mismo nombre', async () => {
    api.register.mockResolvedValue(makeRegisterResponse());
    renderRoute(<RegisterPage />, sampleData.registroRoute);
    await fillRegistration();
    const input = screen.getByLabelText(/^Ciudad de residencia/);
    fireEvent.change(input, makeInput5());
    fireEvent.click(screen.getByRole('option', { name: /La Unión · Nariño/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));
    await waitFor(() => expect(api.register).toHaveBeenCalledWith(expect.objectContaining({
      residenceCountry: 'CO', residenceCity: 'La Unión', residenceCityCode: '52399',
    })));
  });

  it('permite reintentar la carga de ciudades', async () => {
    api.fetchResidenceCities.mockRejectedValueOnce(new Error('offline'));
    renderRoute(<RegisterPage />, sampleData.registroRoute);
    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
    await fillRegistration();
    expect(screen.getByDisplayValue('Bogotá · Bogotá D.C.')).toBeTruthy();
  });

  it('valida la contraseña y su confirmación', async () => {
    renderRoute(<RegisterPage />, sampleData.registroRoute);

    await fillRegistration(sampleData.corta, sampleData.otra);
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(
      await screen.findByText('La contraseña debe tener al menos 12 caracteres.'),
    ).toBeTruthy();
    expect(api.register).not.toHaveBeenCalled();
  });

  it('registra y muestra la confirmación con el enlace de desarrollo', async () => {
    api.register.mockResolvedValue(makeRegisterResponse2());
    renderRoute(<RegisterPage />, sampleData.registroRoute);

    await fillRegistration();
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(await screen.findByRole('heading', { name: 'Revisa el correo del usuario' })).toBeTruthy();
    expect(api.register).toHaveBeenCalledWith({
      email: 'ana@mock.test',
      password: 'frase-segura-123',
      firstName: 'Ana',
      lastName: 'Pérez',
      nationalId: '1234567890',
      residenceAddress: 'Calle 10',
      residenceCity: 'Bogotá',
      residenceCountry: 'CO',
      residenceCityCode: '11001',
      birthDate: '1990-05-17',
      sex: 'femenino',
    });
    expect(screen.getByText('ana@mock.test')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Verificar este correo ahora' }).getAttribute('href'),
    ).toBe('/verify-email?token=token-123');
  });

  it('muestra el error del registro', async () => {
    api.register.mockRejectedValue(
      new ApiError(409, makeEmailTakenError()),
    );
    renderRoute(<RegisterPage />, sampleData.registroRoute);

    await fillRegistration();
    fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

    expect(await screen.findByText('Ese correo ya está registrado')).toBeTruthy();
  });

  it('envía los datos de registro por HTTP y muestra el error si la solicitud expira', async () => {
    const client = await vi.importActual<typeof import('../../src/api/client')>('../../src/api/client');
    api.register.mockImplementation(client.register);
    api.fetchResidenceCities.mockImplementationOnce(client.fetchResidenceCities);
    const transport = installTransport(({ url }) => url === '/auth/residence-cities'
      ? makeHttp200Response()
      : makeTimeoutError());
    try {
      renderRoute(<RegisterPage />, sampleData.registroRoute);
      await fillRegistration();
      fireEvent.click(screen.getByRole('button', { name: 'Crear usuario' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('La solicitud tardó demasiado. Intenta de nuevo.');
      expect(transport.requests).toHaveLength(2);
      const [catalog, request] = transport.requests;
      expect(catalog).toMatchObject({ method: 'get', url: '/auth/residence-cities' });
      expect(request).toMatchObject({ method: 'post', url: '/auth/register' });
      expect(JSON.parse(request.data)).toEqual({
        email: 'ana@mock.test',
        password: 'frase-segura-123',
        firstName: 'Ana',
        lastName: 'Pérez',
        nationalId: '1234567890',
        residenceAddress: 'Calle 10',
        residenceCity: 'Bogotá',
        residenceCountry: 'CO',
        residenceCityCode: '11001',
        birthDate: '1990-05-17',
        sex: 'femenino',
      });
    } finally {
      transport.restore();
    }
  });
});

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    auth.status = 'anonymous';
    api.forgotPassword.mockReset();
  });

  it('valida el correo y envía el enlace', async () => {
    api.forgotPassword.mockResolvedValue(makeForgotPasswordResponse());
    renderRoute(<ForgotPasswordPage />, sampleData.recuperarRoute);

    fireEvent.change(screen.getByLabelText('Correo'), makeCorreoElectronicoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));

    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeTruthy();
    expect(api.forgotPassword).toHaveBeenCalledWith('ana@mock.test');
    expect(
      screen.getByRole('link', { name: 'Restablecer la contraseña ahora' }).getAttribute('href'),
    ).toBe('/reset-password?token=reset-1');
  });

  it('muestra el error al solicitar el enlace', async () => {
    api.forgotPassword.mockRejectedValue(
      new ApiError(500, makeInternalError()),
    );
    renderRoute(<ForgotPasswordPage />, sampleData.recuperarRoute);

    fireEvent.change(screen.getByLabelText('Correo'), makeCorreoElectronicoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Enviar enlace' }));

    expect(await screen.findByText('Servicio no disponible')).toBeTruthy();
  });
});

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    api.resetPassword.mockReset();
    auth.logout.mockReset();
    auth.logout.mockResolvedValue(undefined);
  });

  it('sin token avisa y deshabilita el envío', () => {
    renderRoute(<ResetPasswordPage />, sampleData.resetPasswordRoute);

    expect(screen.getByRole('alert').textContent).toContain('El enlace no incluye un token válido');
    expect(
      (screen.getByRole('button', { name: 'Cambiar contraseña' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('cambia la contraseña y cierra las sesiones', async () => {
    api.resetPassword.mockResolvedValue(makeResetPasswordResponse());
    renderRoute(<ResetPasswordPage />, sampleData.resetPasswordRoute, sampleData.resetPasswordRoute2);

    fireEvent.change(screen.getByLabelText('Contraseña nueva'), makeContrasenaInput());
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), makeContrasenaInput());
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(
      await screen.findByRole('heading', { name: 'Contraseña actualizada' }),
    ).toBeTruthy();
    expect(api.resetPassword).toHaveBeenCalledWith('reset-1', 'frase-segura-123');
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });

  it('muestra el error y la validación de confirmación', async () => {
    renderRoute(<ResetPasswordPage />, sampleData.resetPasswordRoute, sampleData.resetPasswordRoute2);

    fireEvent.change(screen.getByLabelText('Contraseña nueva'), makeContrasenaInput());
    fireEvent.change(screen.getByLabelText('Repite la contraseña'), makeRepiteLaContrasenaInput());
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(api.resetPassword).not.toHaveBeenCalled();
  });
});

describe('VerifyEmailPage', () => {
  it('sin token muestra el error', () => {
    renderRoute(<VerifyEmailPage />, sampleData.verifyEmailRoute);

    expect(
      screen.getByRole('heading', { name: 'No pudimos verificar el correo' }),
    ).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(
      'El enlace no incluye un token de verificación.',
    );
  });

  it('verifica el correo con el token', async () => {
    api.verifyEmail.mockResolvedValue(makeResetPasswordResponse());
    renderRoute(<VerifyEmailPage />, sampleData.verifyEmailRoute, sampleData.verifyEmailRoute2);

    expect(await screen.findByRole('heading', { name: 'Correo verificado' })).toBeTruthy();
    expect(api.verifyEmail).toHaveBeenCalledWith('verify-1');
  });

  it('muestra el error de la API al verificar', async () => {
    api.verifyEmail.mockRejectedValue(
      new ApiError(400, makeTokenInvalidError()),
    );
    renderRoute(<VerifyEmailPage />, sampleData.verifyEmailRoute, sampleData.verifyEmailRoute3);

    expect(
      await screen.findByRole('heading', { name: 'No pudimos verificar el correo' }),
    ).toBeTruthy();
    expect(await screen.findByText('El enlace ya expiró')).toBeTruthy();
  });
});
