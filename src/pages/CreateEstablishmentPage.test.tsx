/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport, type TransportHandler } from '../api/testTransport';

const auth = vi.hoisted(() => ({
  status: 'anonymous' as 'anonymous' | 'authenticated' | 'loading',
  user: null as null | { id: string; email: string; displayName: string },
}));
const membershipsState = vi.hoisted(() => ({
  current: {
    memberships: [] as Array<{
      id: string;
      name: string;
      slug: string;
      status: string;
      groups: string[];
    }>,
    isLoading: false,
    error: null as unknown,
    refetch: vi.fn(),
  },
}));

vi.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ status: auth.status, user: auth.user }),
}));
vi.mock('../auth/useMemberships', () => ({
  useMemberships: () => membershipsState.current,
}));

import type { AuthSession } from '../api/types';
import { useActiveEstablishmentId } from '../dashboard/activeVenue';
import { ONBOARDING_DRAFT_KEY, saveEstablishmentDraft } from '../lib/onboardingDraft';
import { CreateEstablishmentPage } from './CreateEstablishmentPage';

const OWNER_USER = {
  id: 'u-1',
  email: 'ana@example.com',
  displayName: 'Ana Pérez',
};

const CREATED = {
  user: {
    id: 'u-2',
    email: 'camila@example.com',
    status: 'active',
    displayName: 'Camila Ríos',
    nationalId: '1012345678',
    emailVerified: false,
  },
  establishment: {
    id: 'est-new',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    defaultSpace: {
      id: 'sp-1',
      name: 'Cancha 1',
      slug: 'cancha-1',
      sport: 'futbol',
      presentationImageUrl: 'cancha.jpg',
    },
  },
  verification: { required: true },
};

const SESSION: AuthSession = {
  accessToken: 'token',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-13T00:00:00Z',
  user: {
    ...OWNER_USER,
    status: 'active',
    emailVerified: true,
    firstName: null,
    lastName: null,
    nationalId: null,
    residenceAddress: null,
    residenceCity: null,
    birthDate: null,
    sex: null,
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: '2026-01-01T00:00:00Z',
  },
};

const draft = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  transferKey: 'llave-segura-2026',
};

let transport: ReturnType<typeof installTransport>;

function defaultHandler(overrides: TransportHandler): TransportHandler {
  return (request) => {
    if (request.url === '/auth/login') {
      return {
        status: 403,
        data: { code: 'EMAIL_NOT_VERIFIED', message: 'Verifica tu correo antes de iniciar sesión.' },
      };
    }
    return overrides(request);
  };
}

beforeEach(() => {
  auth.status = 'anonymous';
  auth.user = null;
  membershipsState.current = {
    memberships: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  };
  window.sessionStorage.clear();
  transport = installTransport(defaultHandler(() => ({ status: 500 })));
});

afterEach(() => {
  cleanup();
  transport.restore();
  window.sessionStorage.clear();
  vi.clearAllMocks();
});

function PanelStub() {
  const active = useActiveEstablishmentId();
  return (
    <>
      <p>panel general</p>
      <span data-testid="active-venue">{active ?? ''}</span>
    </>
  );
}

function renderWizard() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/crear-establecimiento']}>
        <Routes>
          <Route path="/crear-establecimiento" element={<CreateEstablishmentPage />} />
          <Route path="/login" element={<p>página de login</p>} />
          <Route path="/panel" element={<PanelStub />} />
          <Route path="/" element={<p>inicio público</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function fillVenue(overrides: Partial<typeof draft> = {}) {
  const values = { ...draft, ...overrides };
  fireEvent.change(screen.getByLabelText(/Nombre del establecimiento/), {
    target: { value: values.name },
  });
  fireEvent.change(screen.getByLabelText(/Identificador en la URL/), {
    target: { value: values.slug },
  });
  fireEvent.change(screen.getByLabelText(/Zona horaria/), {
    target: { value: values.timezone },
  });
  fireEvent.change(screen.getByLabelText(/Moneda/), {
    target: { value: values.currency },
  });
  fireEvent.change(screen.getByLabelText(/Llave de transferencias/), {
    target: { value: values.transferKey },
  });
}

function fillAccount() {
  fireEvent.change(screen.getByLabelText(/^Cédula/), {
    target: { value: '1012345678' },
  });
  fireEvent.change(screen.getByLabelText(/Correo del propietario/), {
    target: { value: 'camila@example.com' },
  });
  fireEvent.change(screen.getByLabelText(/Nombre del propietario/), {
    target: { value: 'Camila Ríos' },
  });
  fireEvent.change(screen.getByLabelText(/^Contraseña/), {
    target: { value: 'frase-segura-2026' },
  });
  fireEvent.change(screen.getByLabelText(/^Confirmar contraseña/), {
    target: { value: 'frase-segura-2026' },
  });
  fireEvent.click(screen.getByRole('checkbox'));
}

async function goToAccount() {
  fillVenue();
  fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
  await screen.findByRole('heading', { name: 'Tu cuenta' });
}

function submitAccount() {
  fireEvent.click(screen.getByRole('button', { name: 'Crear sede y cuenta' }));
}

function portalPosts() {
  return transport.requests.filter(
    (request) => request.url === '/portal/owner-onboarding' && request.method === 'post',
  );
}

describe('CreateEstablishmentPage · cuenta nueva', () => {
  it('valida la sede antes de continuar y no envía nada', async () => {
    transport.setHandler(defaultHandler(() => ({ status: 500 })));
    renderWizard();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText('El nombre de la sede es obligatorio.')).toBeTruthy();
    expect(screen.getByText('Ingresa un identificador para la URL.')).toBeTruthy();
    expect(screen.getByText('La llave debe tener al menos 4 caracteres.')).toBeTruthy();
    expect(portalPosts()).toHaveLength(0);
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('autogenera el slug desde el nombre', async () => {
    renderWizard();

    fireEvent.change(screen.getByLabelText(/Nombre del establecimiento/), {
      target: { value: 'Cancha Norte' },
    });

    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Identificador en la URL/) as HTMLInputElement).value,
      ).toBe('cancha-norte'),
    );
  });

  it('guarda solo la sede en sessionStorage y pasa a la cuenta', async () => {
    renderWizard();
    await goToAccount();

    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    expect(screen.getByText('cancha-norte')).toBeTruthy();

    const raw = window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY) ?? '';
    expect(JSON.parse(raw)).toEqual(draft);
    expect(raw).not.toMatch(/1012345678|camila|frase-segura/);
    expect(portalPosts()).toHaveLength(0);
  });

  it('valida cédula, correo, nombre, contraseña y términos sin llamar a la API', async () => {
    renderWizard();
    await goToAccount();

    submitAccount();

    expect(await screen.findByText('Ingresa una cédula de 6 a 10 dígitos.')).toBeTruthy();
    expect(screen.getByText('Ingresa tu correo.')).toBeTruthy();
    expect(screen.getByText('Escribe el nombre que verán tus clientes.')).toBeTruthy();
    expect(
      screen.getByText('La contraseña debe tener al menos 12 caracteres.'),
    ).toBeTruthy();
    expect(screen.getByText('Debes aceptar los términos para continuar.')).toBeTruthy();

    expect(portalPosts()).toHaveLength(0);
    expect(transport.requests.some((request) => request.url === '/auth/register')).toBe(false);
  });

  it('rechaza contraseñas que no coinciden', async () => {
    renderWizard();
    await goToAccount();
    fillAccount();
    fireEvent.change(screen.getByLabelText(/^Confirmar contraseña/), {
      target: { value: 'otra-frase-2026' },
    });

    submitAccount();

    expect(await screen.findByText('Las contraseñas no coinciden.')).toBeTruthy();
    expect(portalPosts()).toHaveLength(0);
  });

  it('crea dueño y sede en un único POST, limpia el borrador y pide verificar el correo', async () => {
    transport.setHandler(
      defaultHandler((request) =>
        request.url === '/portal/owner-onboarding'
          ? { status: 201, data: CREATED }
          : { status: 500 },
      ),
    );
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();

    expect(await screen.findByRole('heading', { name: 'Revisa el correo del propietario' })).toBeTruthy();
    const posts = portalPosts();
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String(posts[0].data))).toEqual({
      user: {
        email: 'camila@example.com',
        nationalId: '1012345678',
        displayName: 'Camila Ríos',
        password: 'frase-segura-2026',
      },
      establishment: draft,
    });
    expect(transport.requests.some((request) => request.url === '/auth/register')).toBe(false);
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(screen.getByText(/Verifica la cuenta e inicia sesión/)).toBeTruthy();
  });

  it('entra directo al panel y selecciona la sede cuando la API abre sesión', async () => {
    transport.setHandler((request) => {
      if (request.url === '/portal/owner-onboarding') return { status: 201, data: CREATED };
      if (request.url === '/auth/login') return { status: 200, data: SESSION };
      return { status: 500 };
    });
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();

    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(screen.getByTestId('active-venue').textContent).toBe('est-new');
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('ofrece iniciar sesión ante una cuenta duplicada y conserva el borrador', async () => {
    transport.setHandler(
      defaultHandler((request) =>
        request.url === '/portal/owner-onboarding'
          ? {
              status: 409,
              data: {
                code: 'ACCOUNT_ALREADY_EXISTS',
                message: 'Ya existe una cuenta con esos datos.',
              },
            }
          : { status: 500 },
      ),
    );
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();

    expect(await screen.findByText(/Ya existe una cuenta con ese correo o esa cédula/)).toBeTruthy();
    const login = screen.getByRole('link', { name: 'Inicia sesión y continúa' });
    expect(login.getAttribute('href')).toBe('/login');
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();

    fireEvent.click(login);
    expect(await screen.findByText('página de login')).toBeTruthy();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();
  });

  it('vuelve a la sede y conserva el borrador cuando el slug ya está ocupado', async () => {
    transport.setHandler(
      defaultHandler((request) =>
        request.url === '/portal/owner-onboarding'
          ? {
              status: 409,
              data: {
                code: 'ESTABLISHMENT_SLUG_TAKEN',
                message: 'El slug de la sede ya está en uso.',
              },
            }
          : { status: 500 },
      ),
    );
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();

    expect(await screen.findByRole('heading', { name: 'Datos de la sede' })).toBeTruthy();
    expect(
      screen.getByText('Ese identificador ya está en uso. Elige otro.'),
    ).toBeTruthy();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();
  });

  it('recupera el borrador de la sede tras abandonar y volver', async () => {
    renderWizard();
    await goToAccount();

    cleanup();
    renderWizard();

    expect(await screen.findByRole('heading', { name: 'Tu cuenta' })).toBeTruthy();
    expect(screen.getByText('Cancha Norte')).toBeTruthy();
    expect((screen.getByLabelText(/Correo del propietario/) as HTMLInputElement).value).toBe('');
  });

  it('conserva el borrador y permite reintentar tras un fallo de red', async () => {
    transport.setHandler(
      defaultHandler((request) =>
        request.url === '/portal/owner-onboarding' ? { error: 'network' } : { status: 500 },
      ),
    );
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();

    expect(await screen.findByText(/No pudimos conectar con el servidor/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Tu cuenta' })).toBeTruthy();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Crear sede y cuenta' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });
});

describe('CreateEstablishmentPage · cuenta existente', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    auth.user = OWNER_USER;
    membershipsState.current = {
      memberships: [
        { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active', groups: ['owner'] },
        { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active', groups: ['player'] },
      ],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    };
  });

  it('muestra los roles y las sedes de la cuenta actual', () => {
    renderWizard();

    expect(screen.getByText(/Crearás la sede con la cuenta/)).toBeTruthy();
    expect(screen.getByText('Sede Norte')).toBeTruthy();
    expect(screen.getByText('Propietario')).toBeTruthy();
    expect(screen.getByText('Sede Sur')).toBeTruthy();
    expect(screen.getByText('Jugador')).toBeTruthy();
    expect(screen.queryByLabelText(/^Contraseña/)).toBeNull();
  });

  it('conserva el borrador tras iniciar sesión y no registra nada antes del envío final', async () => {
    // El cliente llenó la sede, se le pidió iniciar sesión y volvió con sesión.
    saveEstablishmentDraft({ ...draft, name: 'Sede Borrador', slug: 'sede-borrador' });
    transport.setHandler((request) =>
      request.url === '/portal/establishments'
        ? {
            status: 201,
            data: {
              id: 'est-draft',
              name: 'Sede Borrador',
              slug: 'sede-borrador',
              defaultSpace: CREATED.establishment.defaultSpace,
            },
          }
        : { status: 500 },
    );

    renderWizard();

    // El borrador sobrevive al login y precarga el formulario.
    const nameInput = screen.getByLabelText(
      /Nombre del establecimiento/,
    ) as HTMLInputElement;
    expect(nameInput.value).toBe('Sede Borrador');
    // Resumen de roles de la cuenta antes de enviar nada.
    expect(screen.getByText('Propietario')).toBeTruthy();
    expect(screen.getByText('Jugador')).toBeTruthy();
    // Nada se ha registrado todavía y el borrador sigue guardado.
    expect(transport.requests.filter((request) => request.method === 'post')).toHaveLength(
      0,
    );
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();

    // Sólo el envío final crea la sede, y una sola vez.
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText('panel general')).toBeTruthy();

    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments' && request.method === 'post',
    );
    expect(posts).toHaveLength(1);
    expect(portalPosts()).toHaveLength(0);
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('crea la sede con POST /portal/establishments y vuelve al panel', async () => {
    transport.setHandler((request) => {
      if (request.url === '/portal/establishments') {
        return {
          status: 201,
          data: {
            id: 'est-auth',
            name: 'Sede Nueva',
            slug: 'sede-nueva',
            defaultSpace: CREATED.establishment.defaultSpace,
          },
        };
      }
      return { status: 500 };
    });
    renderWizard();

    fillVenue({ name: 'Sede Nueva', slug: 'sede-nueva' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(screen.getByTestId('active-venue').textContent).toBe('est-auth');

    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments' && request.method === 'post',
    );
    expect(posts).toHaveLength(1);
    expect(posts[0].headers.get('Idempotency-Key')).toBe(
      'establishment-onboarding-v1:sede-nueva',
    );
    expect(JSON.parse(String(posts[0].data))).toEqual({
      ...draft,
      name: 'Sede Nueva',
      slug: 'sede-nueva',
    });
    expect(portalPosts()).toHaveLength(0);
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
  });

  it('precarga la sede guardada y marca el slug duplicado sin limpiar el borrador', async () => {
    saveEstablishmentDraft({ ...draft, name: 'Sede Borrador', slug: 'sede-borrador' });
    transport.setHandler((request) =>
      request.url === '/portal/establishments'
        ? {
            status: 409,
            data: {
              code: 'ESTABLISHMENT_SLUG_TAKEN',
              message: 'El slug de la sede ya está en uso.',
            },
          }
        : { status: 500 },
    );
    renderWizard();

    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Sede Borrador');

    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    expect(
      await screen.findByText('Ese identificador ya está en uso. Elige otro.'),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Datos de la sede' })).toBeTruthy();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();
  });

  it('marca el slug cuando la API reutiliza la clave con otros datos', async () => {
    transport.setHandler((request) =>
      request.url === '/portal/establishments'
        ? {
            status: 409,
            data: {
              code: 'IDEMPOTENCY_KEY_REUSED',
              message: 'La clave de idempotencia ya se usó con otros datos.',
            },
          }
        : { status: 500 },
    );
    renderWizard();

    fillVenue({ name: 'Sede Nueva', slug: 'sede-nueva' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    expect(
      await screen.findByText(
        'Ya creaste una sede con ese identificador. Revisa tu panel o elige otro.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Datos de la sede' })).toBeTruthy();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).not.toBeNull();
  });

  it('avisa cuando no puede cargar los roles y deja crear la sede igualmente', () => {
    membershipsState.current = {
      memberships: [],
      isLoading: false,
      error: new Error('fallo'),
      refetch: vi.fn(),
    };

    renderWizard();

    expect(screen.getByText('No pudimos cargar tus roles y sedes.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Crear sede' })).toBeTruthy();
  });
});
