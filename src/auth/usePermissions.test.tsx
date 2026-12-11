/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ status: 'authenticated' as 'authenticated' | 'anonymous' }));
const permsApi = vi.hoisted(() => ({ fetchPermissions: vi.fn() }));

vi.mock('./AuthProvider', () => ({ useAuth: () => ({ status: auth.status }) }));

vi.mock('../api/permissions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/permissions')>();
  return { ...actual, fetchPermissions: permsApi.fetchPermissions };
});

import { usePermissions } from './usePermissions';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

const apiSnapshot = {
  version: 'api-1',
  establishmentId: 'est-1',
  role: 'staff' as const,
  membershipStatus: 'active' as const,
  isPlatformAdmin: false,
  permissions: {
    'booking:read': 'establishment' as const,
    'booking:cancel': 'own' as const,
  },
};

afterEach(() => {
  cleanup();
});

describe('usePermissions sin guard estricto', () => {
  beforeEach(() => {
    auth.status = 'authenticated';
    permsApi.fetchPermissions.mockReset();
  });

  it('usa el fixture de la sede sin llamar a la API', () => {
    const { result } = renderHook(() => usePermissions('est-1'), { wrapper });

    expect(result.current.snapshot?.role).toBe('owner');
    expect(result.current.membershipStatus).toBe('active');
    expect(result.current.permissions['booking:read']).toBe('establishment');
    expect(result.current.requirePermission('booking:read')).toBe(true);
    expect(result.current.requirePermission('booking:read', { scope: 'own' })).toBe(false);
    expect(result.current.requirePermission('booking:read', { scope: 'any' })).toBe(true);
    expect(result.current.requirePermission('booking:unknown')).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(permsApi.fetchPermissions).not.toHaveBeenCalled();
  });

  it('sin sede el fixture es de jugador y no concede permisos de sede', () => {
    const { result } = renderHook(() => usePermissions(), { wrapper });

    expect(result.current.snapshot?.role).toBe('player');
    expect(result.current.snapshot?.establishmentId).toBeNull();
    expect(result.current.membershipStatus).toBeNull();
    expect(result.current.requirePermission('establishment:read')).toBe(true);
    expect(result.current.requirePermission('space:delete')).toBe(true);
    expect(result.current.requirePermission('platform:only')).toBe(false);
  });
});

describe('usePermissions con guard estricto', () => {
  beforeEach(async () => {
    auth.status = 'authenticated';
    permsApi.fetchPermissions.mockReset();
    vi.stubEnv('VITE_AUTHZ_GUARD', 'strict');
    vi.resetModules();
  });

  it('consulta la API y expone los permisos de la sede', async () => {
    permsApi.fetchPermissions.mockResolvedValue(apiSnapshot);
    const { usePermissions: strictUsePermissions } = await import('./usePermissions');

    const { result } = renderHook(() => strictUsePermissions('est-1'), { wrapper });

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(permsApi.fetchPermissions).toHaveBeenCalledWith('est-1');
    expect(result.current.snapshot?.role).toBe('staff');
    expect(result.current.requirePermission('booking:read')).toBe(true);
    expect(result.current.requirePermission('booking:cancel')).toBe(false);
    expect(result.current.requirePermission('booking:cancel', { scope: 'own' })).toBe(true);
  });

  it('expone el error de la API y no cae al fixture', async () => {
    const { ApiError } = await import('../api/client');
    permsApi.fetchPermissions.mockRejectedValue(
      new ApiError(403, { status: 403, code: 'FORBIDDEN', message: 'sin permisos' }),
    );
    const { usePermissions: strictUsePermissions } = await import('./usePermissions');

    const { result } = renderHook(() => strictUsePermissions('est-1'), { wrapper });

    await waitFor(() => expect(result.current.error).toBeTruthy());

    expect(result.current.permissions).toEqual({});
    expect(result.current.snapshot).toBeUndefined();
    expect(result.current.requirePermission('booking:read')).toBe(false);
  });

  it('sin sesión no consulta la API', async () => {
    auth.status = 'anonymous';
    const { usePermissions: strictUsePermissions } = await import('./usePermissions');

    const { result } = renderHook(() => strictUsePermissions('est-1'), { wrapper });

    expect(result.current.isLoading).toBe(false);
    expect(permsApi.fetchPermissions).not.toHaveBeenCalled();
  });
});
