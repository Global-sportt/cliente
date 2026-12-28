/** @vitest-environment jsdom */
import { makeHttp404Status, mockUseFirstAccessChecklist } from './mocks/useFirstAccessChecklist.empty.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { installTransport } from '../api/mocks/testTransport.mock';
import { useFirstAccessChecklist } from '../../src/dashboard/useFirstAccessChecklist';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('useFirstAccessChecklist: sede ausente y API caída', () => {
  it('sin sede no arma pasos, no consulta y no permite descartar', async () => {
    const view = renderHook(() => useFirstAccessChecklist(null), { wrapper });

    expect(view.result.current.steps).toEqual([]);
    expect(view.result.current.done).toBe(0);
    expect(view.result.current.establishmentId).toBeNull();
    expect(view.result.current.queryKey).toBeNull();
    expect(view.result.current.dismissed).toBe(true);

    act(() => view.result.current.dismiss());
    act(() => view.result.current.restore());

    expect(window.localStorage.length).toBe(0);
  });

  it('marca el fallo cuando la API no devuelve la sede', async () => {
    const transport = installTransport(() => (makeHttp404Status()));

    try {
      const view = renderHook(() => useFirstAccessChecklist(mockUseFirstAccessChecklist), { wrapper });

      await waitFor(() => expect(view.result.current.failed).toBe(true));
      // Sin datos reales los pasos existen, pero ninguno se da por cumplido.
      expect(view.result.current.steps.length).toBeGreaterThan(0);
      expect(view.result.current.steps.every((step) => !step.done)).toBe(true);
      expect(view.result.current.dismissed).toBe(false);
      expect(view.result.current.queryKey).toContain('est-9');
    } finally {
      transport.restore();
    }
  });
});
