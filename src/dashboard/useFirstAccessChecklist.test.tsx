/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { installTransport } from '../api/testTransport';
import { dismissFirstAccess, isFirstAccessDismissed } from './firstAccessChecklist';
import { useFirstAccessChecklist } from './useFirstAccessChecklist';

const DETAIL = {
  id: 'est-1',
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  address: 'Calle 1',
  city: 'Cali',
  contactPhone: '3001234567',
  transferKey: null,
  createdAt: '2026-01-01T00:00:00.000Z',
};

const SPACE = {
  id: 'court-1',
  name: 'Cancha 1',
  slug: 'cancha-1',
  sport: 'futbol',
  slotMinutes: 60,
  bufferMinutes: 0,
  basePriceMinor: '90000',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  operatingHours: [{ dayOfWeek: 1, opensAtMinutes: 480, closesAtMinutes: 1320 }],
};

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
      return { status: 200, data: DETAIL };
    }
    return { status: 404, data: { status: 404, message: 'No encontrado' } };
  });
}

describe('useFirstAccessChecklist', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('arma los pasos con los datos reales de la sede', async () => {
    installApi();
    const view = renderHook(() => useFirstAccessChecklist('est-1'), { wrapper });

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
    const view = renderHook(() => useFirstAccessChecklist('est-1'), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));

    const { steps, done } = view.result.current;
    expect(done).toBe(1);
    expect(steps.find((step) => step.id === 'space')!.done).toBe(false);
    expect(steps.find((step) => step.id === 'schedule')!.done).toBe(false);
  });

  it('persiste el descarte y permite restaurarlo', async () => {
    installApi();
    const view = renderHook(() => useFirstAccessChecklist('est-1'), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));
    expect(view.result.current.dismissed).toBe(false);

    act(() => view.result.current.dismiss());

    expect(isFirstAccessDismissed('est-1')).toBe(true);
    await waitFor(() => expect(view.result.current.dismissed).toBe(true));

    act(() => view.result.current.restore());

    expect(isFirstAccessDismissed('est-1')).toBe(false);
    await waitFor(() => expect(view.result.current.dismissed).toBe(false));
  });

  it('sigue omitido después de volver a montar', async () => {
    installApi();
    dismissFirstAccess('est-1');

    const view = renderHook(() => useFirstAccessChecklist('est-1'), { wrapper });

    await waitFor(() => expect(view.result.current.pending).toBe(false));
    expect(view.result.current.dismissed).toBe(true);
  });
});
