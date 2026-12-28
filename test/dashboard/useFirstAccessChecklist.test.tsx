/** @vitest-environment jsdom */
import {
  SPACE,
  makeHttp200DETAIL,
  makeHttp404Status,
  mockUseFirstAccessChecklist,
} from './mocks/useFirstAccessChecklist.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { installTransport } from '../api/mocks/testTransport.mock';
import { dismissFirstAccess, isFirstAccessDismissed } from '../../src/dashboard/firstAccessChecklist';
import { useFirstAccessChecklist } from '../../src/dashboard/useFirstAccessChecklist';

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client }, children);
}

function installApi(spaces: unknown[] = [SPACE]) {
  return installTransport((config) => {
    const url = config.url ?? '';
    if (url.endsWith('/establishments/est-1/spaces')) {
      return { status: 200, data: spaces };
    }
    if (url.endsWith('/establishments/est-1')) {
      return makeHttp200DETAIL();
    }
    return makeHttp404Status();
  });
}

describe('useFirstAccessChecklist', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('arma los pasos con los datos reales de la sede', async () => {
    installApi();
    const view = renderHook(() => useFirstAccessChecklist(mockUseFirstAccessChecklist), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));

    const { steps, done, total } = view.result.current;
    expect(total).toBe(5);
    expect(done).toBe(4);
    expect(steps.find((step) => step.id === 'venue')!.done).toBe(true);
    expect(steps.find((step) => step.id === 'transferKey')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'space')!.href).toBe('/panel/est-1/espacios');
  });

  it('no inventa pasos cumplidos cuando la sede no tiene canchas', async () => {
    installApi([]);
    const view = renderHook(() => useFirstAccessChecklist(mockUseFirstAccessChecklist), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));

    const { steps, done } = view.result.current;
    expect(done).toBe(1);
    expect(steps.find((step) => step.id === 'space')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'schedule')!.done).toBe(false);
  });

  it('persiste el descarte y permite restaurarlo', async () => {
    installApi();
    const view = renderHook(() => useFirstAccessChecklist(mockUseFirstAccessChecklist), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));
    expect(view.result.current.dismissed).toBe(false);

    act(() => view.result.current.dismiss());

    expect(isFirstAccessDismissed(mockUseFirstAccessChecklist)).toBe(true);
    await waitFor(() => expect(view.result.current.dismissed).toBe(true));

    act(() => view.result.current.restore());

    expect(isFirstAccessDismissed(mockUseFirstAccessChecklist)).toBe(false);
    await waitFor(() => expect(view.result.current.dismissed).toBe(false));
  });

  it('sigue omitido después de volver a montar', async () => {
    installApi();
    dismissFirstAccess(mockUseFirstAccessChecklist);

    const view = renderHook(() => useFirstAccessChecklist(mockUseFirstAccessChecklist), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));
    expect(view.result.current.dismissed).toBe(true);
  });
});
