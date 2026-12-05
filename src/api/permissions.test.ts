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

  it('normaliza rol, membresía y bandera de plataforma', async () => {
    request.mockResolvedValue({
      version: 'v2',
      establishmentId: 'e1',
      role: 'owner',
      membershipStatus: 'active',
      isPlatformAdmin: false,
      permissions: { 'venue:read': 'establishment' },
    });

    await expect(fetchPermissions('e1')).resolves.toMatchObject({
      role: 'owner',
      isPlatformAdmin: false,
      membershipStatus: 'active',
    });
  });

  it('degrada un rol desconocido a null sin romper el contrato', async () => {
    request.mockResolvedValue({
      version: 'v3',
      establishmentId: null,
      role: 'superuser',
      membershipStatus: null,
      isPlatformAdmin: true,
      permissions: {},
    });

    await expect(fetchPermissions()).resolves.toMatchObject({
      role: null,
      isPlatformAdmin: true,
    });
  });

  it('sin sede omite params y rechaza sede distinta', async () => {
    request.mockResolvedValueOnce({
      version: 'v1',
      establishmentId: null,
      membershipStatus: 'active',
      permissions: { 'venue:read': 'own' },
    });
    await fetchPermissions();
    expect(request).toHaveBeenLastCalledWith('/auth/me/permissions', {
      params: undefined,
    });

    request.mockResolvedValueOnce({
      version: 'v1',
      establishmentId: 'other',
      membershipStatus: 'active',
      permissions: {},
    });
    await expect(fetchPermissions('e1')).rejects.toMatchObject({
      code: 'PERMISSIONS_VENUE_MISMATCH',
    });
  });
});