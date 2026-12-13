/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ASSIGNABLE_GROUP_LABEL,
  addMembership,
  removeMembership,
  updateMembership,
} from './memberships';
import { installTransport } from './testTransport';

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

const membership = {
  id: 'm1',
  establishmentId: 'e1',
  userId: 'u2',
  email: 'ana@mock.test',
  displayName: 'Ana',
  groupSlug: 'staff',
  status: 'active',
  createdAt: '2026-12-01T10:00:00.000Z',
};

const bodyOf = (raw: unknown): unknown =>
  typeof raw === 'string' ? JSON.parse(raw) : raw;

describe('membresías', () => {
  it('etiqueta los grupos asignables', () => {
    expect(ASSIGNABLE_GROUP_LABEL).toEqual({ owner: 'Dueño', staff: 'Administrador' });
  });

  it('agrega una membresía a la sede', async () => {
    transport.setHandler(() => ({ status: 201, data: membership }));

    const created = await addMembership('e 1', { userId: 'u2', groupSlug: 'staff' });

    expect(created).toEqual(membership);
    expect(transport.requests[0].url).toBe('/establishments/e%201/memberships');
    expect(transport.requests[0].method).toBe('post');
    expect(bodyOf(transport.requests[0].data)).toEqual({
      userId: 'u2',
      groupSlug: 'staff',
    });
  });

  it('actualiza estado o grupo por PATCH', async () => {
    transport.setHandler(() => ({ status: 200, data: membership }));

    await updateMembership('e1', 'm 1', { status: 'suspended' });

    expect(transport.requests[0].url).toBe('/establishments/e1/memberships/m%201');
    expect(transport.requests[0].method).toBe('patch');
    expect(bodyOf(transport.requests[0].data)).toEqual({ status: 'suspended' });
  });

  it('da de baja con DELETE', async () => {
    transport.setHandler(() => ({ status: 200, data: { ...membership, status: 'removed' } }));

    const removed = await removeMembership('e1', 'm1');

    expect(removed.status).toBe('removed');
    expect(transport.requests[0].url).toBe('/establishments/e1/memberships/m1');
    expect(transport.requests[0].method).toBe('delete');
  });
});
