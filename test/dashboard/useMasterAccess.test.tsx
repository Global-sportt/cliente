/** @vitest-environment jsdom */
import { makeAuthenticatedUseAuthResponse, makeAnonymousUseAuthResponse } from './mocks/useMasterAccess.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { useAuth } = vi.hoisted(() => ({ useAuth: vi.fn() }));
const { routesPreviewOpen } = vi.hoisted(() => ({ routesPreviewOpen: vi.fn() }));
const { fetchAdminUsers } = vi.hoisted(() => ({ fetchAdminUsers: vi.fn() }));

vi.mock('../../src/auth/AuthProvider', () => ({ useAuth }));
vi.mock('../../src/auth/routePreview', () => ({ routesPreviewOpen }));
vi.mock('../../src/api/adminUsers', () => ({ fetchAdminUsers }));

import { useMasterAccess } from '../../src/dashboard/useMasterAccess';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

describe('useMasterAccess', () => {
  beforeEach(() => {
    useAuth.mockReset();
    routesPreviewOpen.mockReset();
    fetchAdminUsers.mockReset();
  });

  it('en vista previa autenticada concede acceso sin consultar la API', () => {
    useAuth.mockReturnValue(makeAuthenticatedUseAuthResponse());
    routesPreviewOpen.mockReturnValue(true);

    const { result } = renderHook(() => useMasterAccess(), { wrapper });

    expect(result.current).toMatchObject({
      isMaster: true,
      checking: false,
      users: [],
      error: null,
      denied: false,
    });
    expect(fetchAdminUsers).not.toHaveBeenCalled();
  });

  it('sin sesión no habilita la consulta ni concede acceso', () => {
    useAuth.mockReturnValue(makeAnonymousUseAuthResponse());
    routesPreviewOpen.mockReturnValue(false);

    const { result } = renderHook(() => useMasterAccess(), { wrapper });

    expect(result.current.isMaster).toBe(false);
    expect(result.current.checking).toBe(false);
    expect(fetchAdminUsers).not.toHaveBeenCalled();
  });
});
