/** @vitest-environment node */
import {
  sampleData,
  membership,
  makeHttp201Membership,
  mockAddMembership,
  makeAddMembership,
  makeHttp200Membership,
  mockUpdateMembership,
  mockUpdateMembership2,
  makeSuspendedUpdateMembership,
  makeRemovedStatus,
  makeHttp204Response,
  mockEmail,
  mockPassword,
  mockEmail2,
} from './mocks/memberships.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ASSIGNABLE_GROUP_LABEL,
  addMembership,
  removeMembership,
  updateMembership,
} from '../../src/api/memberships';
import { login, logout } from '../../src/api/client';
import { installTransport } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  // El cliente lee la cookie CSRF de `document`; en node no existe.
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport();
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

const bodyOf = (raw: unknown): unknown =>
  typeof raw === 'string' ? JSON.parse(raw) : raw;

describe('membresías', () => {
  it('etiqueta los grupos asignables', () => {
    expect(ASSIGNABLE_GROUP_LABEL).toEqual({ owner: 'Dueño', staff: 'Administrador' });
  });

  it('agrega una membresía a la sede', async () => {
    transport.setHandler(() => (makeHttp201Membership()));

    const created = await addMembership(mockAddMembership, makeAddMembership());

    expect(created).toEqual(membership);
    expect(transport.requests[0].url).toBe('/establishments/e%201/memberships');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toEqual({
      userId: 'u2',
      groupSlug: 'staff',
    });
  });

  it('actualiza estado o grupo por PATCH', async () => {
    transport.setHandler(() => (makeHttp200Membership()));

    await updateMembership(mockUpdateMembership, mockUpdateMembership2, makeSuspendedUpdateMembership());

    expect(transport.requests[0].url).toBe('/establishments/e1/memberships/m%201');
    expect(transport.requests[0].method).toBe('patch');
    expect(bodyOf(transport.requests[0].data)).toEqual({ status: 'suspended' });
  });

  it('da de baja con DELETE', async () => {
    transport.setHandler(() => (makeRemovedStatus()));

    const removed = await removeMembership(sampleData.e1Id, sampleData.m1Id);

    expect(removed.status).toBe('removed');
    expect(transport.requests[0].url).toBe('/establishments/e1/memberships/m1');
    expect(transport.requests[0].method).toBe('delete');
  });

  it('no agrega la membresía si la cuenta cambió mientras la API responde', async () => {
    let account = 'first';
    transport.setHandler(async ({ url, method }) => {
      const path = url ?? '';
      if (path === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: account }, accessToken: account },
        };
      }
      if (path === '/auth/logout') return makeHttp204Response();
      if (path === '/establishments/e1/memberships' && method === 'post') {
        account = 'second';
        await login(mockEmail, mockPassword);
        return makeHttp201Membership();
      }
      throw new Error(`Solicitud inesperada: ${path}`);
    });

    await login(mockEmail2, mockPassword);
    try {
      await expect(
        addMembership(mockUpdateMembership, makeAddMembership()),
      ).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/establishments/e1/memberships',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });
});
