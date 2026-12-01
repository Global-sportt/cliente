import { beforeEach, describe, expect, it, vi } from 'vitest';

const { request } = vi.hoisted(() => ({
  request: vi.fn(),
}));

vi.mock('./client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./client')>();
  return { ...actual, request };
});

import { fetchPermissions } from './permissions';

describe('fetchPermissions', () => {
  beforeEach(() => {
    request.mockReset();
  });

  it('pide permisos con establishmentId en params', async () => {
    request.mockResolvedValue({
      version: 'v1',
      establishmentId: 'e1',
      membershipStatus: 'active',
      permissions: { 'venue:read': 'establishment' },
    });
    await expect(fetchPermissions('e1')).resolves.toMatchObject({
      establishmentId: 'e1',
      permissions: { 'venue:read': 'establishment' },
    });
    expect(request).toHaveBeenCalledWith('/auth/me/permissions', {
      params: { establishmentId: 'e1' },
    });
  });
});