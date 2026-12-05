import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchPermissions } from './permissions';
import { clearPermissionsCache } from './permissionsCache';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

beforeEach(() => {
  // Sin esto, `e1@v2` quedaría en memoria del caso anterior y la aserción
  // recibiría el objeto cacheado en vez de la respuesta recién normalizada.
  clearPermissionsCache();
});

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('fetchPermissions', () => {
  it('pide permisos con establishmentId en params', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: {
        version: 'v1',
        establishmentId: 'e1',
        membershipStatus: 'active',
        permissions: { 'venue:read': 'establishment' },
      },
    }));

    await expect(fetchPermissions('e1')).resolves.toMatchObject({
      establishmentId: 'e1',
      permissions: { 'venue:read': 'establishment' },
    });
    expect(transport.requests[0].url).toBe('/auth/me/permissions');
    expect(transport.requests[0].params).toEqual({ establishmentId: 'e1' });
  });

  it('normaliza rol, membresía y bandera de plataforma', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: {
        version: 'v2',
        establishmentId: 'e1',
        role: 'owner',
        membershipStatus: 'active',
        isPlatformAdmin: false,
        permissions: { 'venue:read': 'establishment' },
      },
    }));

    await expect(fetchPermissions('e1')).resolves.toMatchObject({
      role: 'owner',
      isPlatformAdmin: false,
      membershipStatus: 'active',
    });
  });

  it.each([
    ['cadena "false"', 'false'],
    ['cadena "true"', 'true'],
    ['número 1', 1],
    ['null', null],
    ['campo ausente', undefined],
  ])(
    'degrada isPlatformAdmin no booleano a false (%s)',
    async (_caso, valor) => {
      const data: Record<string, unknown> = {
        version: 'v2',
        establishmentId: 'e1',
        role: 'owner',
        membershipStatus: 'active',
        permissions: { 'venue:read': 'establishment' },
      };
      if (valor !== undefined) data.isPlatformAdmin = valor;

      transport = installTransport(() => ({ status: 200, data }));

      await expect(fetchPermissions('e1')).resolves.toMatchObject({
        isPlatformAdmin: false,
      });
    },
  );

  it('degrada un rol desconocido a null sin romper el contrato', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: {
        version: 'v3',
        establishmentId: null,
        role: 'superuser',
        membershipStatus: null,
        isPlatformAdmin: true,
        permissions: {},
      },
    }));

    await expect(fetchPermissions()).resolves.toMatchObject({
      role: null,
      isPlatformAdmin: true,
    });
  });

  it('sin sede omite params y rechaza sede distinta', async () => {
    transport = installTransport(() => ({
      status: 200,
      data: {
        version: 'v1',
        establishmentId: null,
        membershipStatus: 'active',
        permissions: { 'venue:read': 'own' },
      },
    }));

    await fetchPermissions();
    expect(transport.requests[0].params).toBeUndefined();

    transport.setHandler(() => ({
      status: 200,
      data: {
        version: 'v1',
        establishmentId: 'other',
        membershipStatus: 'active',
        permissions: {},
      },
    }));

    await expect(fetchPermissions('e1')).rejects.toMatchObject({
      code: 'PERMISSIONS_VENUE_MISMATCH',
    });
  });
});
