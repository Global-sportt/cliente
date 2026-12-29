import {
  makeHttp200Version,
  mockFetchPermissions,
  makeHttp200Version2,
  makeCases,
  makeVersionAndEstablishmentId,
  makeHttp200Version3,
  makeHttp200Version4,
  makeHttp200Version5,
} from './mocks/permissions.mock';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fetchPermissions } from '../../src/api/permissions';
import { clearPermissionsCache } from '../../src/api/permissionsCache';
import { installTransport } from './mocks/testTransport.mock';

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
    transport = installTransport(() => (makeHttp200Version()));

    await expect(fetchPermissions(mockFetchPermissions)).resolves.toMatchObject({
      establishmentId: 'e1',
      permissions: { 'venue:read': 'establishment' },
    });
    expect(transport.requests[0].url).toBe('/auth/me/permissions');
    expect(transport.requests[0].params).toEqual({ establishmentId: 'e1' });
  });

  it('normaliza rol, membresía y bandera de plataforma', async () => {
    transport = installTransport(() => (makeHttp200Version2()));

    await expect(fetchPermissions(mockFetchPermissions)).resolves.toMatchObject({
      role: 'owner',
      isPlatformAdmin: false,
      membershipStatus: 'active',
    });
  });

  it.each(makeCases())(
    'degrada isPlatformAdmin no booleano a false (%s)',
    async (_caso, valor) => {
      const data: Record<string, unknown> = makeVersionAndEstablishmentId();
      if (valor !== undefined) data.isPlatformAdmin = valor;

      transport = installTransport(() => ({ status: 200, data }));

      await expect(fetchPermissions(mockFetchPermissions)).resolves.toMatchObject({
        isPlatformAdmin: false,
      });
    },
  );

  it('degrada un rol desconocido a null sin romper el contrato', async () => {
    transport = installTransport(() => (makeHttp200Version3()));

    await expect(fetchPermissions()).resolves.toMatchObject({
      role: null,
      isPlatformAdmin: true,
    });
  });

  it('sin sede omite params y rechaza sede distinta', async () => {
    transport = installTransport(() => (makeHttp200Version4()));

    await fetchPermissions();
    expect(transport.requests[0].params).toBeUndefined();

    transport.setHandler(() => (makeHttp200Version5()));

    await expect(fetchPermissions(mockFetchPermissions)).rejects.toMatchObject({
      code: 'PERMISSIONS_VENUE_MISMATCH',
    });
  });
});
