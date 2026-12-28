/** @vitest-environment jsdom */
import {
  sampleData,
  PLAYER_ID,
  PUBLIC_BASE,
  BIRTH_DATE,
  OLD_AVATAR,
  makeServer,
  mockEmail,
  mockDisplayName,
  mockFirstName,
  mockLastName,
  mockNationalId,
  mockCreatedAt,
  mockAccessToken,
  mockAccessTokenExpiresAt,
  makeUploadsNotConfiguredError,
  makeValidationErrorError,
  makeCases,
  makeFile,
  makeTuFechaDeNacimientoInput,
  mockAgeLabel,
} from './mocks/HomePage.profile.integration.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchMe } from '../../src/api/client';
import type { AvatarUploadTicket } from '../../src/api/profile';
import { installTransport, type TransportHandler } from '../api/mocks/testTransport.mock';
import type { AuthSession, PublicUser } from '../../src/api/types';
import { AuthProvider } from '../../src/auth/AuthProvider';
import { ageLabel } from '../../src/credits/creditModel';
import { dateInTimeZone } from '../../src/dashboard/venueTime';
import { localTimeZone } from '../../src/lib/localTimeZone';
import { HomePage } from '../../src/pages/HomePage';

/**
 * Integración de la ficha de perfil del cliente contra el contrato real de
 * `api-cu-cuentas` (dc53cae + d152347 + 6c4e566):
 *
 *   POST /me/uploads/avatar → PUT a la URL firmada → PATCH /me/profile →
 *   GET /auth/me → recarga (POST /auth/refresh restaura la sesión y el portal
 *   vuelve a pedir GET /auth/me cuando la caché no está fresca).
 *
 * Sólo se sustituye el transporte de Axios y el `fetch` del almacenamiento:
 * corren el cliente HTTP real (sesión, CSRF, normalización de errores), el
 * flujo de `src/api/profile.ts`, `AuthProvider` y la página. Los cuerpos que se
 * afirman son los del DTO de la API, no una invención del test.
 */

interface ServerState {
  avatarUrl: string | null;
  birthDate: string | null;
}

const server: ServerState = makeServer();
const presignBodies: Array<{ contentType: string; sizeBytes: number }> = [];
const patchBodies: Array<Record<string, unknown>> = [];
const presignRequests: Array<Record<string, string>> = [];
const patchRequests: Array<Record<string, string>> = [];
const storagePuts: Array<{ url: string; init: RequestInit }> = [];
let tickets: AvatarUploadTicket[] = [];
let meGets = 0;
let presignStatus = 201;
let patchFails = false;

function publicUser(): PublicUser {
  return {
    id: PLAYER_ID,
    email: mockEmail,
    status: sampleData.status,
    emailVerified: true,
    displayName: mockDisplayName,
    firstName: mockFirstName,
    lastName: mockLastName,
    nationalId: mockNationalId,
    residenceAddress: null,
    residenceCity: null,
    birthDate: server.birthDate,
    sex: null,
    avatarUrl: server.avatarUrl,
    locale: 'es-CO',
    createdAt: mockCreatedAt,
  };
}

function sessionBody(): AuthSession {
  return {
    accessToken: mockAccessToken,
    tokenType: 'Bearer',
    expiresIn: 900,
    accessTokenExpiresAt: mockAccessTokenExpiresAt,
    user: publicUser(),
  };
}

/** Ticket con la forma exacta de `UploadTicket` en la API. */
function ticketFor(contentType: string, sizeBytes: number): AvatarUploadTicket {
  const index = tickets.length + 1;
  const key = `users/${PLAYER_ID}/avatar/${String(index).repeat(8)}-${String(index).repeat(4)}-4${String(index).repeat(3)}-8${String(index).repeat(3)}-${String(index).repeat(12)}.png`;
  const ticket: AvatarUploadTicket = {
    uploadUrl: `${PUBLIC_BASE}/${key}?X-Amz-Signature=sig-${index}`,
    method: 'PUT',
    headers: { 'content-type': contentType },
    key,
    publicUrl: `${PUBLIC_BASE}/${key}`,
    expiresAt: mockAccessTokenExpiresAt,
    maxBytes: 20 * 1024 * 1024,
    // La API firma el `content-length` con el tamaño declarado y lo publica.
    sizeBytes,
  };
  tickets.push(ticket);
  return ticket;
}

function headersOf(config: { headers?: unknown }): Record<string, string> {
  const source = (config.headers ?? {}) as { toJSON?: () => Record<string, string> };
  const raw = source.toJSON ? source.toJSON() : (source as Record<string, string>);
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(raw)) {
    headers[name.toLowerCase()] = String(value);
  }
  return headers;
}

const handler: TransportHandler = (config) => {
  const method = (config.method ?? 'get').toLowerCase();
  const url = config.url ?? '';

  if (url === '/auth/refresh' && method === 'post') {
    return { status: 200, data: sessionBody() };
  }

  if (url === '/auth/me' && method === 'get') {
    meGets += 1;
    return { status: 200, data: publicUser() };
  }

  if (url === '/me/uploads/avatar' && method === 'post') {
    presignRequests.push(headersOf(config));
    if (presignStatus !== 201) {
      return makeUploadsNotConfiguredError();
    }
    const body = JSON.parse(String(config.data)) as {
      contentType: string;
      sizeBytes: number;
    };
    presignBodies.push(body);
    return { status: 201, data: ticketFor(body.contentType, body.sizeBytes) };
  }

  if (url === '/me/profile' && method === 'patch') {
    patchRequests.push(headersOf(config));
    const body = JSON.parse(String(config.data)) as Record<string, unknown>;
    patchBodies.push(body);
    if (patchFails) {
      return makeValidationErrorError();
    }
    if (typeof body.birthDate === 'string') server.birthDate = body.birthDate;
    if (typeof body.avatarUrl === 'string') server.avatarUrl = body.avatarUrl;
    return {
      status: 200,
      data: {
        userId: PLAYER_ID,
        displayName: mockDisplayName,
        birthDate: server.birthDate,
        avatarUrl: server.avatarUrl,
        phone: null,
      },
    };
  }

  throw new Error(`ruta no simulada: ${method.toUpperCase()} ${url}`);
};

let transport: ReturnType<typeof installTransport>;

function renderApp() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={makeCases()}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<HomePage />} />
          </Routes>
        </AuthProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

/** Recarga: se desmonta el árbol y el portal vuelve a restaurar la sesión. */
async function reload() {
  cleanup();
  renderApp();
  expect(
    await screen.findByRole('heading', { name: 'Hola, Ana.' }),
  ).toBeTruthy();
}

function imageFile(type = 'image/png', size = 2048): File {
  const file = new File(makeFile(), 'foto.png', { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

async function uploadPhoto(): Promise<void> {
  fireEvent.change(screen.getByLabelText('Cambiar foto'), {
    target: { files: [imageFile()] },
  });
  await waitFor(() => expect(patchBodies).toHaveLength(tickets.length));
}

beforeEach(() => {
  vi.clearAllMocks();
  document.cookie = 'reservas_csrf=csrf-token';
  server.avatarUrl = null;
  server.birthDate = null;
  presignBodies.length = 0;
  patchBodies.length = 0;
  presignRequests.length = 0;
  patchRequests.length = 0;
  storagePuts.length = 0;
  tickets = [];
  meGets = 0;
  presignStatus = 201;
  patchFails = false;
  transport = installTransport(handler);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      storagePuts.push({ url: String(input), init: init ?? {} });
      return new Response(null, { status: 200 });
    }),
  );
});

afterEach(() => {
  transport.restore();
  cleanup();
  vi.unstubAllGlobals();
});

describe('HomePage · perfil del cliente contra la API real (mtuf)', () => {
  it('carga la foto con el shape exacto de presign, PUT y PATCH, y la recarga la conserva', async () => {
    renderApp();
    expect(
      await screen.findByRole('heading', { name: 'Hola, Ana.' }),
    ).toBeTruthy();
    expect(document.querySelector('.profile-photo-fallback')).toBeTruthy();

    await uploadPhoto();

    // POST /me/uploads/avatar: sólo `contentType` y `sizeBytes`, autenticado y
    // con CSRF, tal como lo valida `PresignAvatarUploadDto`.
    expect(presignBodies).toHaveLength(1);
    expect(Object.keys(presignBodies[0])).toEqual(['contentType', 'sizeBytes']);
    expect(presignBodies[0]).toEqual({ contentType: 'image/png', sizeBytes: 2048 });
    expect(presignRequests[0].authorization).toBe('Bearer access-token');
    expect(presignRequests[0]['x-csrf-token']).toBe('csrf-token');

    // PUT: la URL firmada, el método que devolvió la API y sólo sus cabeceras.
    const ticket = tickets[0];
    expect(storagePuts).toHaveLength(1);
    expect(storagePuts[0].url).toBe(ticket.uploadUrl);
    expect(storagePuts[0].init.method).toBe('PUT');
    expect(storagePuts[0].init.headers).toEqual({ 'content-type': 'image/png' });
    expect(storagePuts[0].init.body).toBeInstanceOf(File);
    expect(JSON.stringify(storagePuts[0].init.headers)).not.toContain(
      'Authorization',
    );

    // PATCH /me/profile: el body exacto que espera `UpdateMyProfileDto`.
    expect(patchBodies).toHaveLength(1);
    expect(patchBodies[0]).toEqual({ avatarUrl: ticket.publicUrl });
    expect(Object.keys(patchBodies[0])).toEqual(['avatarUrl']);
    expect(patchRequests[0].authorization).toBe('Bearer access-token');
    expect(patchRequests[0]['content-type']).toBe('application/json');

    // GET /auth/me tras guardar: la ficha pinta la foto persistida.
    const profileImage = await screen.findByAltText('Foto de Ana Pérez');
    expect(profileImage.getAttribute('src')).toBe(ticket.publicUrl);
    expect(meGets).toBe(1);
    expect(
      (document.querySelector('.avatar') as HTMLImageElement).getAttribute('src'),
    ).toBe(ticket.publicUrl);

    // Recarga: la foto sobrevive porque la API la devuelve, no el estado local.
    await reload();
    expect(
      (await screen.findByAltText('Foto de Ana Pérez')).getAttribute('src'),
    ).toBe(ticket.publicUrl);
    const me = await fetchMe();
    expect(me.avatarUrl).toBe(ticket.publicUrl);
  });

  it('registra y corrige la fecha con el PATCH del contrato y la recarga muestra la edad', async () => {
    renderApp();
    expect(
      await screen.findByRole('heading', { name: 'Hola, Ana.' }),
    ).toBeTruthy();

    const input = screen.getByLabelText('Tu fecha de nacimiento');
    fireEvent.change(input, { target: { value: BIRTH_DATE } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));

    await waitFor(() => expect(patchBodies).toHaveLength(1));
    expect(patchBodies[0]).toEqual({ birthDate: BIRTH_DATE });
    expect(Object.keys(patchBodies[0])).toEqual(['birthDate']);
    expect(await screen.findByText('23 abr 1995')).toBeTruthy();

    // Corrección: la segunda fecha reemplaza la primera.
    fireEvent.change(screen.getByLabelText('Tu fecha de nacimiento'), makeTuFechaDeNacimientoInput());
    fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha' }));

    await waitFor(() => expect(patchBodies).toHaveLength(2));
    expect(patchBodies[1]).toEqual({ birthDate: '1990-01-01' });
    expect(await screen.findByText('1 ene 1990')).toBeTruthy();

    const expectedAge = ageLabel(mockAgeLabel, dateInTimeZone(localTimeZone()));
    expect(screen.getByText(expectedAge)).toBeTruthy();

    // Recarga: fecha y edad vienen de la API.
    await reload();
    expect(screen.getByText('1 ene 1990')).toBeTruthy();
    expect(screen.getByText(expectedAge)).toBeTruthy();
    expect((await fetchMe()).birthDate).toBe('1990-01-01');
  });

  it('deja "Sin registrar" cuando el cliente aún no guardó fecha ni foto', async () => {
    renderApp();
    expect(
      await screen.findByRole('heading', { name: 'Hola, Ana.' }),
    ).toBeTruthy();

    expect(screen.getAllByText('Sin registrar')).toHaveLength(2);
    expect(
      (screen.getByLabelText('Tu fecha de nacimiento') as HTMLInputElement).value,
    ).toBe('');
    expect(document.querySelector('.profile-photo-fallback')).toBeTruthy();
  });

  it('un error del PATCH conserva la foto y la fecha anteriores', async () => {
    server.avatarUrl = OLD_AVATAR;
    server.birthDate = BIRTH_DATE;
    renderApp();
    expect(
      (await screen.findByAltText('Foto de Ana Pérez')).getAttribute('src'),
    ).toBe(OLD_AVATAR);

    patchFails = true;
    await uploadPhoto();

    expect(
      await screen.findByText('avatarUrl debe ser una foto subida por este usuario.'),
    ).toBeTruthy();
    // La ficha sigue mostrando lo anterior: ni la foto nueva ni la fecha cambiada.
    expect(
      (document.querySelector('.profile-photo-image') as HTMLImageElement).getAttribute(
        'src',
      ),
    ).toBe(OLD_AVATAR);
    expect(screen.getByText('23 abr 1995')).toBeTruthy();
    expect(server.avatarUrl).toBe(OLD_AVATAR);

    await reload();
    expect(
      (await screen.findByAltText('Foto de Ana Pérez')).getAttribute('src'),
    ).toBe(OLD_AVATAR);
    expect(screen.getByText('23 abr 1995')).toBeTruthy();
  });

  it('un presign fallido no sube ni reemplaza la foto actual', async () => {
    server.avatarUrl = OLD_AVATAR;
    renderApp();
    expect(
      (await screen.findByAltText('Foto de Ana Pérez')).getAttribute('src'),
    ).toBe(OLD_AVATAR);

    presignStatus = 503;
    fireEvent.change(screen.getByLabelText('Cambiar foto'), {
      target: { files: [imageFile()] },
    });

    expect(
      await screen.findByText('La carga de imágenes no está configurada.'),
    ).toBeTruthy();
    expect(storagePuts).toHaveLength(0);
    expect(patchBodies).toHaveLength(0);
    expect(
      (document.querySelector('.profile-photo-image') as HTMLImageElement).getAttribute(
        'src',
      ),
    ).toBe(OLD_AVATAR);
  });
});
