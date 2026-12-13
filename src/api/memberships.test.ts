/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport } from './testTransport';
import {
  ASSIGNABLE_GROUP_LABEL,
  addMembership,
  removeMembership,
  updateMembership,
} from './memberships';

let transport: ReturnType<typeof installTransport> | undefined;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
});

afterEach(() => {
  transport?.restore();
  transport = undefined;
  vi.unstubAllGlobals();
});

function calls() {
  return (transport?.requests ?? []).map((request) => ({
    method: (request.method ?? 'get').toLowerCase(),
    url: request.url,
    data: typeof request.data === 'string' ? JSON.parse(request.data) : request.data,
  }));
}

function reply(data: unknown, status = 200) {
  transport = installTransport(() => ({ status, data }));
  return transport;
}

describe('miembros de la sede (`/establishments/:id/memberships`)', () => {
  it('etiqueta los grupos asignables con los nombres del portal', () => {
    expect(ASSIGNABLE_GROUP_LABEL).toEqual({
      staff: 'Administrador',
      owner: 'Dueño',
    });
  });

  it('invita con POST y el usuario declarado', async () => {
    reply({ id: 'm-1', status: 'invited' }, 201);
    const input = { userId: 'user-9', groupSlug: 'staff' } as const;

    await addMembership('est-1', input);

    const [invite] = calls();
    expect(invite.method).toBe('post');
    expect(invite.url).toBe('/establishments/est-1/memberships');
    expect(invite.data).toEqual(input);
  });

  it('actualiza el grupo y el estado con PATCH', async () => {
    reply({ id: 'm-1' });
    const input = { groupSlug: 'owner', status: 'active' } as const;

    await updateMembership('est-1', 'm 1', input);

    const [patch] = calls();
    expect(patch.method).toBe('patch');
    expect(patch.url).toBe('/establishments/est-1/memberships/m%201');
    expect(patch.data).toEqual(input);
  });

  it('da de baja con DELETE (soft delete → removed)', async () => {
    reply({ id: 'm-1', status: 'removed' });

    await removeMembership('est-1', 'm-1');

    const [remove] = calls();
    expect(remove.method).toBe('delete');
    expect(remove.url).toBe('/establishments/est-1/memberships/m-1');
  });
});
