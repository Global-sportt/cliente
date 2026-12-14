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
const sessionClock = vi.hoisted(() => ({ version: 0 }));
vi.mock('../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/client')>();
  return {
    ...actual,
    // La versión que ve la página es la real más el desplazamiento que mueve
    // cada prueba; así el guardia del cliente y la página hablan del mismo
    // número y solo un cambio real durante el login los separa.
    currentSessionVersion: () => actual.currentSessionVersion() + sessionClock.version,
  };
});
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
import { logout } from '../api/client';
import { establishmentIdempotencyKey } from '../api/portal';
import type { TransportReply } from '../api/testTransport';
import { useActiveEstablishmentId } from '../dashboard/activeVenue';
import {
  ONBOARDING_ALTERNATIVE_DRAFT_PREFIX,
  ONBOARDING_DRAFT_KEY,
  ONBOARDING_OWNER_DRAFT_PREFIX,
  readAlternativeDraft,
  readEstablishmentDraft,
  saveEstablishmentDraft,
} from '../lib/onboardingDraft';
import {
  establishmentAttemptFor,
  readEstablishmentAttempt,
} from '../lib/onboardingAttempt';
import {
  readEstablishmentConfirmation,
  saveEstablishmentConfirmation,
} from '../lib/establishmentConfirmation';
import { CreateEstablishmentPage } from './CreateEstablishmentPage';

const OTHER_USER = {
  id: 'u-9',
  email: 'bruno@example.com',
  displayName: 'Bruno Díaz',
};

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

/**
 * Sustituye `sessionStorage` por un doble. Ojo: en este entorno la
 * `Storage.prototype` global no intercepta el `sessionStorage` de jsdom (otro
 * realm), así que espiar el prototipo no simula un navegador bloqueado.
 */
function installSessionStorage(storage: {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}): () => void {
  const original = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
  Object.defineProperty(window, 'sessionStorage', {
    configurable: true,
    value: storage,
  });
  return () => {
    if (original) Object.defineProperty(window, 'sessionStorage', original);
  };
}

beforeEach(() => {
  auth.status = 'anonymous';
  auth.user = null;
  sessionClock.version = 0;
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
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return {
          status: 200,
          data: [membershipOf('est-draft', 'Sede Borrador', 'sede-borrador')],
        };
      }
      if (request.url === '/portal/establishments') {
        return {
          status: 201,
          data: {
            id: 'est-draft',
            name: 'Sede Borrador',
            slug: 'sede-borrador',
            defaultSpace: CREATED.establishment.defaultSpace,
          },
        };
      }
      return { status: 500 };
    });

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
    expect(readEstablishmentDraft('u-1')).not.toBeNull();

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
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-auth')] };
      }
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
    // La adopción pidió la lista fresca de sedes al servidor, no la caché.
    expect(
      transport.requests.filter((request) => request.url === '/me/establishments'),
    ).toHaveLength(1);
    expect(posts[0].headers.get('Idempotency-Key')).toBe(
      establishmentIdempotencyKey({
        ...draft,
        name: 'Sede Nueva',
        slug: 'sede-nueva',
      }),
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
    expect(readEstablishmentDraft('u-1')).not.toBeNull();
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
    expect(readEstablishmentDraft('u-1')).not.toBeNull();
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

/* ------------------------------------------------------------------ */
/* Sesión, abandono y respuestas que llegan tarde                      */
/* ------------------------------------------------------------------ */

function deferredReply(): {
  promise: Promise<TransportReply>;
  resolve: (reply: TransportReply) => void;
} {
  let resolve!: (reply: TransportReply) => void;
  const promise = new Promise<TransportReply>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function ownerDraft(userId: string) {
  return readEstablishmentDraft(userId);
}

function createdVenue(id: string) {
  return {
    id,
    name: 'Sede Nueva',
    slug: 'sede-nueva',
    defaultSpace: CREATED.establishment.defaultSpace,
  };
}

/**
 * Respuesta de `GET /me/establishments`. La página exige que la lista fresca
 * incluya la sede recién creada antes de seleccionarla y navegar.
 */
function membershipOf(id: string, name = 'Sede Nueva', slug = 'sede-nueva') {
  return { id, name, slug, status: 'active', groups: ['owner'] };
}

describe('CreateEstablishmentPage · respuestas abandonadas', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    auth.user = OWNER_USER;
  });

  it('no muestra ni reenvía el alta de una cuenta a otra en la misma pestaña', async () => {
    const pending = deferredReply();
    transport.setHandler((request) =>
      request.url === '/portal/establishments' ? pending.promise : { status: 500 },
    );
    renderWizard();

    fillVenue({ name: 'Sede de Ana', slug: 'sede-de-ana' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    await waitFor(() => expect(ownerDraft('u-1')?.name).toBe('Sede de Ana'));

    // Otra cuenta entra en la misma pestaña: el asistente se reinicia vacío.
    cleanup();
    auth.user = OTHER_USER;
    renderWizard();

    const nameInput = screen.getByLabelText(
      /Nombre del establecimiento/,
    ) as HTMLInputElement;
    expect(nameInput.value).toBe('');
    expect(screen.queryByDisplayValue('Sede de Ana')).toBeNull();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(ownerDraft('u-9')).toBeNull();

    // La respuesta de la cuenta anterior llega ahora: no se adopta para nadie.
    pending.resolve({ status: 201, data: createdVenue('est-ana') });
    await waitFor(() =>
      expect(transport.requests.filter((request) => request.method === 'post')).toHaveLength(1),
    );

    expect((screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value).toBe(
      '',
    );
    expect(screen.queryByText('panel general')).toBeNull();
  });

  it('no borra con una respuesta anterior el borrador nuevo de la cuenta', async () => {
    const pending = deferredReply();
    transport.setHandler((request) =>
      request.url === '/portal/establishments' ? pending.promise : { status: 500 },
    );
    renderWizard();

    fillVenue({ name: 'Sede de Ana', slug: 'sede-de-ana' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() => expect(ownerDraft('u-1')?.name).toBe('Sede de Ana'));

    cleanup();
    saveEstablishmentDraft({ ...draft, name: 'Sede Nueva', slug: 'sede-nueva' }, 'u-1');
    renderWizard();

    pending.resolve({ status: 201, data: createdVenue('est-ana') });
    await waitFor(() =>
      expect(transport.requests.filter((request) => request.method === 'post')).toHaveLength(1),
    );

    expect(ownerDraft('u-1')?.name).toBe('Sede Nueva');
    expect((screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value).toBe(
      'Sede Nueva',
    );
  });

  it('reintenta el alta sin respuesta con la misma clave y el mismo cuerpo', async () => {
    let attempts = 0;
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-replay')] };
      }
      if (request.url !== '/portal/establishments') return { status: 500 };
      attempts += 1;
      return attempts === 1
        ? { error: 'timeout' }
        : { status: 201, data: createdVenue('est-replay') };
    });
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText(/La solicitud tardó demasiado/)).toBeTruthy();

    // Vuelve al alta antes de que el panel la adopte y reintenta igual.
    cleanup();
    renderWizard();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    expect(await screen.findByText('panel general')).toBeTruthy();
    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments',
    );
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get('Idempotency-Key')).toBe(
      posts[0].headers.get('Idempotency-Key'),
    );
    expect(String(posts[1].data)).toBe(String(posts[0].data));
  });

  it('estrena clave en vez de reutilizarla con un cuerpo distinto', async () => {
    transport.setHandler((request) =>
      request.url === '/portal/establishments' ? { error: 'timeout' } : { status: 500 },
    );
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText(/La solicitud tardó demasiado/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Llave de transferencias/), {
      target: { value: 'llave-distinta-2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() =>
      expect(
        transport.requests.filter((request) => request.url === '/portal/establishments'),
      ).toHaveLength(2),
    );

    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments',
    );
    const firstBody = JSON.parse(String(posts[0].data));
    const secondBody = JSON.parse(String(posts[1].data));
    expect(secondBody.slug).toBe(firstBody.slug);
    expect(secondBody.name).toBe(firstBody.name);
    expect(secondBody.transferKey).not.toBe(firstBody.transferKey);
    expect(posts[1].headers.get('Idempotency-Key')).not.toBe(
      posts[0].headers.get('Idempotency-Key'),
    );
  });

  it('registra el 201 aunque la persona haya salido y al volver continúa sin segundo POST', async () => {
    const pending = deferredReply();
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-ana')] };
      }
      return request.url === '/portal/establishments'
        ? pending.promise
        : { status: 500 };
    });
    renderWizard();

    fillVenue({ name: 'Sede de Ana', slug: 'sede-de-ana' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() => expect(ownerDraft('u-1')?.name).toBe('Sede de Ana'));

    // La persona salió antes de que llegara el 201.
    cleanup();
    pending.resolve({ status: 201, data: createdVenue('est-ana') });
    await waitFor(() => expect(readEstablishmentConfirmation('u-1')).not.toBeNull());

    // El acuse es de A: B no lo ve en la misma pestaña.
    auth.user = OTHER_USER;
    renderWizard();
    expect(screen.queryByRole('heading', { name: 'Sede creada' })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Datos de la sede' })).toBeTruthy();

    // A vuelve: ve la sede creada y continúa al panel sin repetir el alta.
    cleanup();
    auth.user = OWNER_USER;
    renderWizard();
    expect(await screen.findByRole('heading', { name: 'Sede creada' })).toBeTruthy();
    expect(screen.getByText(/Sede de Ana/)).toBeTruthy();
    // El acuse no guarda la llave de transferencias.
    expect(JSON.stringify(readEstablishmentConfirmation('u-1'))).not.toContain(
      'llave-segura-2026',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al panel' }));
    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(screen.getByTestId('active-venue').textContent).toBe('est-ana');
    expect(
      transport.requests.filter((request) => request.url === '/portal/establishments'),
    ).toHaveLength(1);
    expect(readEstablishmentConfirmation('u-1')).toBeNull();
  });

  it('una respuesta antigua no consume el intento nuevo de la cuenta', async () => {
    const first = deferredReply();
    const second = deferredReply();
    let attempts = 0;
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-nueva')] };
      }
      if (request.url !== '/portal/establishments') return { status: 500 };
      attempts += 1;
      return attempts === 1 ? first.promise : second.promise;
    });
    renderWizard();

    fillVenue({ name: 'Sede de Ana', slug: 'sede-de-ana' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() => expect(ownerDraft('u-1')?.name).toBe('Sede de Ana'));
    const firstKey = readEstablishmentAttempt('u-1')?.idempotencyKey;

    // Vuelve, edita y envía un alta nueva mientras la primera sigue en vuelo.
    cleanup();
    renderWizard();
    fillVenue({ name: 'Sede Nueva', slug: 'sede-nueva' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() =>
      expect(readEstablishmentAttempt('u-1')?.input.name).toBe('Sede Nueva'),
    );
    const secondKey = readEstablishmentAttempt('u-1')?.idempotencyKey;
    expect(secondKey).not.toBe(firstKey);

    // El 201 viejo llega ahora: no consume el intento ni el borrador nuevos.
    first.resolve({ status: 201, data: createdVenue('est-ana') });
    await waitFor(() =>
      expect(
        transport.requests.filter((request) => request.url === '/portal/establishments'),
      ).toHaveLength(2),
    );
    expect(readEstablishmentConfirmation('u-1')).toBeNull();
    expect(readEstablishmentAttempt('u-1')?.idempotencyKey).toBe(secondKey);
    expect(ownerDraft('u-1')?.name).toBe('Sede Nueva');

    second.resolve({ status: 201, data: createdVenue('est-nueva') });
    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(screen.getByTestId('active-venue').textContent).toBe('est-nueva');
  });

  it('recupera el intento exacto tras un timeout sin impedir editar con clave nueva', async () => {
    let attempts = 0;
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-recovered')] };
      }
      if (request.url !== '/portal/establishments') return { status: 500 };
      attempts += 1;
      return attempts === 1
        ? { error: 'timeout' }
        : { status: 201, data: createdVenue('est-recovered') };
    });
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText(/La solicitud tardó demasiado/)).toBeTruthy();
    const firstKey = readEstablishmentAttempt('u-1')?.idempotencyKey;

    // La persona edita; el intento original sigue recuperable.
    fireEvent.change(screen.getByLabelText(/Nombre del establecimiento/), {
      target: { value: 'Otro nombre' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar intento' }));

    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Cancha Norte');
    expect(screen.getByText(/Recuperamos el intento original/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText('panel general')).toBeTruthy();

    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments',
    );
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get('Idempotency-Key')).toBe(firstKey);
    expect(String(posts[1].data)).toBe(String(posts[0].data));
  });

  it('descarta explícitamente el intento incierto y permite editar con clave nueva', async () => {
    let attempts = 0;
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-fresh')] };
      }
      if (request.url !== '/portal/establishments') return { status: 500 };
      attempts += 1;
      return attempts === 1
        ? { error: 'timeout' }
        : { status: 201, data: createdVenue('est-fresh') };
    });
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText(/La solicitud tardó demasiado/)).toBeTruthy();
    const firstKey = readEstablishmentAttempt('u-1')?.idempotencyKey;

    fireEvent.click(screen.getByRole('button', { name: 'Descartar intento' }));
    expect(readEstablishmentAttempt('u-1')).toBeNull();
    expect(screen.getByText(/Descartamos el intento anterior/)).toBeTruthy();

    // Editar y enviar estrena clave sin reutilizar el intento descartado.
    fireEvent.change(screen.getByLabelText(/Llave de transferencias/), {
      target: { value: 'llave-nueva-2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText('panel general')).toBeTruthy();

    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments',
    );
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get('Idempotency-Key')).not.toBe(firstKey);
  });

  it('bloquea editar la sede mientras se envía', async () => {
    const pending = deferredReply();
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-lock')] };
      }
      return request.url === '/portal/establishments'
        ? pending.promise
        : { status: 500 };
    });
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    await waitFor(() =>
      expect(
        (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).disabled,
      ).toBe(true),
    );

    pending.resolve({ status: 201, data: createdVenue('est-lock') });
    expect(await screen.findByText('panel general')).toBeTruthy();
  });

  it('un 201 viejo no reemplaza el acuse de un alta posterior de la cuenta', async () => {
    const first = deferredReply();
    const second = deferredReply();
    let attempts = 0;
    transport.setHandler((request) => {
      if (request.url !== '/portal/establishments') return { status: 500 };
      attempts += 1;
      return attempts === 1 ? first.promise : second.promise;
    });
    renderWizard();

    fillVenue({ name: 'Sede de Ana', slug: 'sede-de-ana' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() => expect(ownerDraft('u-1')?.name).toBe('Sede de Ana'));

    // Alta posterior de la misma cuenta mientras la primera sigue en vuelo.
    cleanup();
    renderWizard();
    fillVenue({ name: 'Sede Nueva', slug: 'sede-nueva' });
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    await waitFor(() =>
      expect(readEstablishmentAttempt('u-1')?.input.name).toBe('Sede Nueva'),
    );

    // El alta nueva se confirma sin que la persona la adopte: su acuse queda.
    cleanup();
    second.resolve({ status: 201, data: createdVenue('est-nueva') });
    await waitFor(() =>
      expect(readEstablishmentConfirmation('u-1')?.establishmentId).toBe('est-nueva'),
    );

    // La respuesta vieja llega después: no pisa el acuse del alta nueva.
    first.resolve({ status: 201, data: createdVenue('est-ana') });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(readEstablishmentConfirmation('u-1')?.establishmentId).toBe('est-nueva');
    expect(readEstablishmentConfirmation('u-1')?.name).toBe('Sede Nueva');
  });
});

describe('CreateEstablishmentPage · lectura fresca de sedes', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    auth.user = OWNER_USER;
  });

  it('conserva el acuse si la lista fresca todavía no incluye la sede y reintenta sin segundo POST', async () => {
    let mine: Array<ReturnType<typeof membershipOf>> = [membershipOf('est-otra')];
    transport.setHandler((request) => {
      if (request.url === '/portal/establishments') {
        return { status: 201, data: createdVenue('est-tarde') };
      }
      if (request.url === '/me/establishments') {
        return { status: 200, data: mine };
      }
      return { status: 500 };
    });
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    // El 201 llegó, pero la lista no muestra la sede: no se adopta ni navega.
    expect(await screen.findByRole('heading', { name: 'Sede creada' })).toBeTruthy();
    expect(screen.getByText(/tu lista de sedes todavía no la muestra/)).toBeTruthy();
    expect(screen.queryByText('panel general')).toBeNull();
    expect(readEstablishmentConfirmation('u-1')?.establishmentId).toBe('est-tarde');

    // La lista ya la incluye: continuar navega y limpia el acuse, sin POST nuevo.
    mine = [membershipOf('est-tarde')];
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al panel' }));

    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(screen.getByTestId('active-venue').textContent).toBe('est-tarde');
    expect(
      transport.requests.filter((request) => request.url === '/portal/establishments'),
    ).toHaveLength(1);
    expect(readEstablishmentConfirmation('u-1')).toBeNull();
  });

  it('propaga el error del refetch tras el 201 y permite reintentar sin segundo POST', async () => {
    let mineStatus = 500;
    transport.setHandler((request) => {
      if (request.url === '/portal/establishments') {
        return { status: 201, data: createdVenue('est-red') };
      }
      if (request.url === '/me/establishments') {
        return mineStatus === 200
          ? { status: 200, data: [membershipOf('est-red')] }
          : { status: mineStatus };
      }
      return { status: 500 };
    });
    renderWizard();

    fillVenue();
    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

    expect(await screen.findByRole('heading', { name: 'Sede creada' })).toBeTruthy();
    expect(screen.getByText(/tu lista de sedes todavía no la muestra/)).toBeTruthy();
    expect(readEstablishmentConfirmation('u-1')?.establishmentId).toBe('est-red');
    expect(
      transport.requests.filter((request) => request.url === '/portal/establishments'),
    ).toHaveLength(1);

    mineStatus = 200;
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al panel' }));

    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(
      transport.requests.filter((request) => request.url === '/portal/establishments'),
    ).toHaveLength(1);
    expect(readEstablishmentConfirmation('u-1')).toBeNull();
  });

  it('no limpia el acuse si la lectura fresca falla al continuar al panel', async () => {
    saveEstablishmentConfirmation({
      userId: 'u-1',
      establishmentId: 'est-pend',
      idempotencyKey: 'key-pend',
      name: 'Sede Pendiente',
      startedAt: 1,
    });
    let attempts = 0;
    transport.setHandler((request) => {
      if (request.url !== '/me/establishments') return { status: 500 };
      attempts += 1;
      return attempts === 1
        ? { status: 500 }
        : { status: 200, data: [membershipOf('est-pend', 'Sede Pendiente')] };
    });
    renderWizard();

    expect(await screen.findByRole('heading', { name: 'Sede creada' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al panel' }));

    // El error se propaga y el acuse sigue ahí para el reintento.
    expect(await screen.findByText(/Intenta de nuevo/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Sede creada' })).toBeTruthy();
    expect(readEstablishmentConfirmation('u-1')?.establishmentId).toBe('est-pend');
    expect(screen.queryByText('panel general')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al panel' }));

    expect(await screen.findByText('panel general')).toBeTruthy();
    expect(screen.getByTestId('active-venue').textContent).toBe('est-pend');
    expect(readEstablishmentConfirmation('u-1')).toBeNull();
    expect(
      transport.requests.filter((request) => request.url === '/portal/establishments'),
    ).toHaveLength(0);
  });
});

describe('CreateEstablishmentPage · alta anónima abandonada', () => {
  it('no inicia sesión si la respuesta de alta llega después de salir', async () => {
    const pending = deferredReply();
    transport.setHandler(defaultHandler((request) =>
      request.url === '/portal/owner-onboarding' ? pending.promise : { status: 500 },
    ));
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();
    await waitFor(() => expect(portalPosts()).toHaveLength(1));

    cleanup();
    pending.resolve({ status: 201, data: CREATED });
    await waitFor(() => expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull());

    expect(transport.requests.some((request) => request.url === '/auth/login')).toBe(false);
  });

  it('no inicia sesión con el alta abandonada cuando la sesión cambió', async () => {
    const pending = deferredReply();
    transport.setHandler(defaultHandler((request) =>
      request.url === '/portal/owner-onboarding' ? pending.promise : { status: 500 },
    ));
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();
    await waitFor(() => expect(portalPosts()).toHaveLength(1));

    // Otra cuenta entra en la pestaña mientras el alta sigue sin respuesta.
    sessionClock.version += 1;
    pending.resolve({ status: 201, data: CREATED });

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Tu cuenta' })).toBeTruthy(),
    );
    expect(transport.requests.some((request) => request.url === '/auth/login')).toBe(false);
    expect(
      screen.queryByRole('heading', { name: 'Revisa el correo del propietario' }),
    ).toBeNull();
    expect(window.sessionStorage.getItem(ONBOARDING_DRAFT_KEY)).toBeNull();
    expect(JSON.stringify(window.sessionStorage)).not.toMatch(
      /frase-segura|1012345678|camila@example/,
    );
  });

  it('no navega ni anuncia el alta si otra cuenta entró durante el login automático', async () => {
    const pendingLogin = deferredReply();
    transport.setHandler((request) => {
      if (request.url === '/portal/owner-onboarding') {
        return { status: 201, data: CREATED };
      }
      if (request.url === '/auth/login') return pendingLogin.promise;
      if (request.url === '/auth/logout') return { status: 204 };
      return { status: 500 };
    });
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();
    await waitFor(() => expect(portalPosts()).toHaveLength(1));
    await waitFor(() =>
      expect(transport.requests.some((request) => request.url === '/auth/login')).toBe(true),
    );

    // Otra cuenta entra en la pestaña con la respuesta del login en vuelo: la
    // sesión del alta ya no puede instalarse.
    await logout();
    pendingLogin.resolve({ status: 200, data: SESSION });

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Crear sede y cuenta' })).toBeTruthy(),
    );
    expect(screen.queryByText('panel general')).toBeNull();
    expect(
      screen.queryByRole('heading', { name: 'Revisa el correo del propietario' }),
    ).toBeNull();
  });

  it('bloquea editar la sede mientras se crea la cuenta', async () => {
    const pending = deferredReply();
    transport.setHandler(defaultHandler((request) =>
      request.url === '/portal/owner-onboarding' ? pending.promise : { status: 500 },
    ));
    renderWizard();
    await goToAccount();
    fillAccount();

    submitAccount();

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Editar sede' }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );

    pending.resolve({ status: 201, data: CREATED });
    expect(
      await screen.findByRole('heading', { name: 'Revisa el correo del propietario' }),
    ).toBeTruthy();
  });
});

/* ------------------------------------------------------------------ */
/* Respaldo alternativo del traspaso y almacenamiento roto             */
/* ------------------------------------------------------------------ */

const ALTERNATIVE_OWNER = { ...draft, name: 'Sede Propia', slug: 'sede-propia' };
const ALTERNATIVE_TRANSFER = {
  ...draft,
  name: 'Sede Traspaso',
  slug: 'sede-traspaso',
};

describe('CreateEstablishmentPage · respaldo alternativo del traslado', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    auth.user = OWNER_USER;
    // La cuenta ya tenía su borrador y el traspaso anónimo llegó después.
    saveEstablishmentDraft(ALTERNATIVE_OWNER, 'u-1');
    saveEstablishmentDraft(ALTERNATIVE_TRANSFER);
  });

  it('ofrece recuperar el respaldo y conserva el borrador activo en su lugar', () => {
    renderWizard();

    // El borrador propio sigue siendo el activo y el traspaso no se perdió.
    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Sede Propia');
    expect(screen.getByText(/Tenemos otro borrador de sede/)).toBeTruthy();
    expect(screen.getByText('Sede Traspaso')).toBeTruthy();
    expect(readAlternativeDraft('u-1')).toEqual(ALTERNATIVE_TRANSFER);
    expect(transport.requests.filter((request) => request.method === 'post')).toHaveLength(
      0,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Recuperar respaldo' }));

    // Los datos del respaldo pasan al formulario y quedan como borrador activo.
    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Sede Traspaso');
    expect(readEstablishmentDraft('u-1')).toEqual(ALTERNATIVE_TRANSFER);
    // Nada se pierde: el borrador anterior ocupa ahora el respaldo.
    expect(readAlternativeDraft('u-1')).toEqual(ALTERNATIVE_OWNER);
    expect(screen.getByText(/Recuperamos el respaldo/)).toBeTruthy();
    expect(transport.requests.filter((request) => request.method === 'post')).toHaveLength(
      0,
    );
  });

  it('descarta el respaldo sin tocar el borrador activo', () => {
    renderWizard();

    fireEvent.click(screen.getByRole('button', { name: 'Descartar respaldo' }));

    expect(readAlternativeDraft('u-1')).toBeNull();
    expect(readEstablishmentDraft('u-1')).toEqual(ALTERNATIVE_OWNER);
    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Sede Propia');
    expect(screen.queryByRole('button', { name: 'Recuperar respaldo' })).toBeNull();
    expect(screen.getByText(/Descartamos el respaldo/)).toBeTruthy();
  });

  it('no expone el respaldo a otra cuenta de la misma pestaña', () => {
    // A adopta el traspaso: queda como respaldo de su cuenta, no de la clave
    // anónima.
    renderWizard();
    expect(readAlternativeDraft('u-1')).toEqual(ALTERNATIVE_TRANSFER);

    cleanup();
    auth.user = OTHER_USER;
    renderWizard();

    expect(screen.queryByRole('button', { name: 'Recuperar respaldo' })).toBeNull();
    expect(screen.queryByText('Sede Traspaso')).toBeNull();
    expect(readAlternativeDraft('u-9')).toBeNull();
    expect(readEstablishmentDraft('u-9')).toBeNull();
  });

  it('no ofrece respaldo cuando el traspaso ocupó el borrador de la cuenta', () => {
    cleanup();
    window.sessionStorage.clear();
    saveEstablishmentDraft(ALTERNATIVE_TRANSFER);

    renderWizard();

    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Sede Traspaso');
    expect(screen.queryByRole('button', { name: 'Recuperar respaldo' })).toBeNull();
    expect(readAlternativeDraft('u-1')).toBeNull();
  });

  it('valida la edición actual del formulario antes de consumir el respaldo', async () => {
    renderWizard();

    // La persona borra el nombre: la edición actual ya no es una sede válida.
    fireEvent.change(screen.getByLabelText(/Nombre del establecimiento/), {
      target: { value: '' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar respaldo' }));

    // El respaldo no se consumió y el error se muestra en su campo.
    expect(await screen.findByText('El nombre de la sede es obligatorio.')).toBeTruthy();
    expect(screen.getByText(/el respaldo sigue disponible/)).toBeTruthy();
    expect(readAlternativeDraft('u-1')).toEqual(ALTERNATIVE_TRANSFER);
    expect(readEstablishmentDraft('u-1')).toEqual(ALTERNATIVE_OWNER);
    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('');

    // Con la edición válida, el intercambio usa lo que hay AHORA en el
    // formulario, no el borrador guardado.
    fireEvent.change(screen.getByLabelText(/Nombre del establecimiento/), {
      target: { value: 'Sede Editada' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar respaldo' }));

    expect(
      (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
    ).toBe('Sede Traspaso');
    expect(readEstablishmentDraft('u-1')).toEqual(ALTERNATIVE_TRANSFER);
    expect(readAlternativeDraft('u-1')).toEqual({
      ...ALTERNATIVE_OWNER,
      name: 'Sede Editada',
    });
  });

  it('no anuncia el descarte si el navegador no deja borrar el respaldo', () => {
    const data = new Map<string, string>([
      [
        `${ONBOARDING_OWNER_DRAFT_PREFIX}u-1`,
        JSON.stringify(ALTERNATIVE_OWNER),
      ],
      [
        `${ONBOARDING_ALTERNATIVE_DRAFT_PREFIX}u-1`,
        JSON.stringify([ALTERNATIVE_TRANSFER]),
      ],
    ]);
    const restore = installSessionStorage({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => {
        data.set(key, value);
      },
      removeItem: () => {
        throw new Error('bloqueado');
      },
    });

    try {
      renderWizard();
      fireEvent.click(screen.getByRole('button', { name: 'Descartar respaldo' }));

      // No se anuncia un descarte que el almacén conserva.
      expect(screen.queryByText(/Descartamos el respaldo/)).toBeNull();
      expect(screen.getByText(/El navegador no dejó borrar el respaldo/)).toBeTruthy();
      expect(readAlternativeDraft('u-1')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Recuperar respaldo' })).toBeNull();

      // Tampoco reaparece al volver a montar la página.
      cleanup();
      renderWizard();
      expect(screen.queryByRole('button', { name: 'Recuperar respaldo' })).toBeNull();
      expect(readAlternativeDraft('u-1')).toBeNull();
      expect(readEstablishmentDraft('u-1')).toEqual(ALTERNATIVE_OWNER);
      expect(
        (screen.getByLabelText(/Nombre del establecimiento/) as HTMLInputElement).value,
      ).toBe('Sede Propia');
    } finally {
      restore();
    }
  });
});

describe('CreateEstablishmentPage · almacenamiento inutilizable', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    auth.user = OWNER_USER;
  });

  it('crea la sede con un solo POST aunque sessionStorage falle siempre', async () => {
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-sin-storage')] };
      }
      return request.url === '/portal/establishments'
        ? { status: 201, data: createdVenue('est-sin-storage') }
        : { status: 500 };
    });
    const blocked = () => {
      throw new Error('sin almacenamiento');
    };
    const restore = installSessionStorage({
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });

    try {
      renderWizard();
      fillVenue({ name: 'Sede Nueva', slug: 'sede-nueva' });
      fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

      expect(await screen.findByText('panel general')).toBeTruthy();
      expect(
        transport.requests.filter((request) => request.url === '/portal/establishments'),
      ).toHaveLength(1);
    } finally {
      restore();
    }
  });

  it('conserva el acuse en memoria si el almacenamiento falla y continúa sin segundo POST', async () => {
    let mineReady = false;
    transport.setHandler((request) => {
      if (request.url === '/portal/establishments') {
        return { status: 201, data: createdVenue('est-memoria') };
      }
      if (request.url === '/me/establishments') {
        return mineReady
          ? { status: 200, data: [membershipOf('est-memoria')] }
          : { status: 500 };
      }
      return { status: 500 };
    });
    const blocked = () => {
      throw new Error('sin almacenamiento');
    };
    const restore = installSessionStorage({
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    });

    try {
      renderWizard();
      fillVenue();
      fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));

      // La lista no confirma la sede: el acuse no cabe en sessionStorage, pero
      // vive en memoria para esta cuenta.
      expect(await screen.findByRole('heading', { name: 'Sede creada' })).toBeTruthy();
      expect(readEstablishmentConfirmation('u-1')?.establishmentId).toBe('est-memoria');

      // La persona sale y vuelve: el acuse en memoria sobrevive al desmontaje.
      cleanup();
      mineReady = true;
      renderWizard();
      expect(await screen.findByRole('heading', { name: 'Sede creada' })).toBeTruthy();
      expect(screen.getByText(/Cancha Norte/)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Continuar al panel' }));
      expect(await screen.findByText('panel general')).toBeTruthy();
      expect(screen.getByTestId('active-venue').textContent).toBe('est-memoria');
      expect(
        transport.requests.filter((request) => request.url === '/portal/establishments'),
      ).toHaveLength(1);
      expect(readEstablishmentConfirmation('u-1')).toBeNull();
    } finally {
      restore();
    }
  });

  it('un remount no reenvía el alta pendiente: recupera su clave al enviar', async () => {
    transport.setHandler((request) => {
      if (request.url === '/me/establishments') {
        return { status: 200, data: [membershipOf('est-remount')] };
      }
      return request.url === '/portal/establishments'
        ? { status: 201, data: createdVenue('est-remount') }
        : { status: 500 };
    });
    saveEstablishmentDraft(draft, 'u-1');
    const attempt = establishmentAttemptFor('u-1', draft);

    // Dos montajes del asistente sin tocar nada: no hay ningún POST.
    renderWizard();
    cleanup();
    renderWizard();
    expect(
      transport.requests.filter((request) => request.url === '/portal/establishments'),
    ).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Crear sede' }));
    expect(await screen.findByText('panel general')).toBeTruthy();

    const posts = transport.requests.filter(
      (request) => request.url === '/portal/establishments',
    );
    expect(posts).toHaveLength(1);
    expect(posts[0].headers.get('Idempotency-Key')).toBe(attempt.idempotencyKey);
  });
});