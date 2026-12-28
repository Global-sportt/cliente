/** @vitest-environment jsdom */
import {
  sampleData,
  makeMockResetResponse,
  makeMockResetResponse2,
  mockUseAdminChatThread,
  makeSetQueryData,
  makeSetQueryData2,
  makeSetQueryData3,
  makeRerender,
  makeSetQueryData4,
  makeRerender2,
  makeRerender3,
  makeMutateAsync,
  mockMutateAsync,
  makeMutateAsync2,
  mockUseMarkAdminChatRead,
} from './mocks/useChat.venueScope.mock';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fetchClientChatThread: vi.fn(),
  fetchAdminChatThreads: vi.fn(),
  fetchAdminChatThread: vi.fn(),
  sendClientChatMessage: vi.fn(),
  markClientChatRead: vi.fn(),
  sendAdminChatMessage: vi.fn(),
  markAdminChatRead: vi.fn(),
  clearPermissionsCache: vi.fn(),
}));

vi.mock('../../src/api/chat', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/chat')>();
  return {
    ...actual,
    fetchClientChatThread: api.fetchClientChatThread,
    fetchAdminChatThreads: api.fetchAdminChatThreads,
    fetchAdminChatThread: api.fetchAdminChatThread,
    sendClientChatMessage: api.sendClientChatMessage,
    markClientChatRead: api.markClientChatRead,
    sendAdminChatMessage: api.sendAdminChatMessage,
    markAdminChatRead: api.markAdminChatRead,
  };
});

vi.mock('../../src/api/permissionsCache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/api/permissionsCache')>();
  return { ...actual, clearPermissionsCache: api.clearPermissionsCache };
});

import { chatKeys } from '../../src/api/chat';
import {
  useAdminChatThread,
  useAdminChatThreads,
  useChatVenueScope,
  useClientChatThread,
  useMarkAdminChatRead,
  useMarkClientChatRead,
  useSendAdminChatMessage,
  useSendClientChatMessage,
} from '../../src/dashboard/useChat';

let client: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.fetchClientChatThread.mockReset().mockResolvedValue(makeMockResetResponse());
  api.fetchAdminChatThreads.mockReset().mockResolvedValue([]);
  api.fetchAdminChatThread.mockReset().mockResolvedValue(makeMockResetResponse());
  api.sendClientChatMessage.mockReset().mockResolvedValue(makeMockResetResponse2());
  api.markClientChatRead.mockReset().mockResolvedValue(undefined);
  api.sendAdminChatMessage.mockReset().mockResolvedValue(makeMockResetResponse2());
  api.markAdminChatRead.mockReset().mockResolvedValue(undefined);
  api.clearPermissionsCache.mockReset();
});

describe('useChat: consultas sin sede', () => {
  it('no pide hilos sin sede activa', () => {
    const clientThread = renderHook(() => useClientChatThread(null), { wrapper });
    const inbox = renderHook(() => useAdminChatThreads(null, sampleData.all), { wrapper });
    const adminThread = renderHook(() => useAdminChatThread(mockUseAdminChatThread, null), {
      wrapper,
    });

    expect(clientThread.result.current.fetchStatus).toBe('idle');
    expect(inbox.result.current.fetchStatus).toBe('idle');
    expect(adminThread.result.current.fetchStatus).toBe('idle');
    expect(api.fetchClientChatThread).not.toHaveBeenCalled();
    expect(api.fetchAdminChatThreads).not.toHaveBeenCalled();
    expect(api.fetchAdminChatThread).not.toHaveBeenCalled();
  });
});

describe('useChatVenueScope', () => {
  it('descarta los hilos de la sede anterior y la caché de permisos', () => {
    client.setQueryData(chatKeys.clientThread('est-a'), makeSetQueryData());
    client.setQueryData(chatKeys.clientThread('est-b'), makeSetQueryData2());
    client.setQueryData(makeSetQueryData3(), { items: [] });

    const { rerender } = renderHook(
      ({ id }: { id: string | null }) => useChatVenueScope(id),
      { wrapper, initialProps: { id: 'est-a' as string | null } },
    );

    rerender(makeRerender());

    expect(client.getQueryData(chatKeys.clientThread('est-a'))).toBeUndefined();
    expect(client.getQueryData(chatKeys.clientThread('est-b'))).toEqual({ id: 'b' });
    expect(client.getQueryData(makeSetQueryData3())).toEqual({ items: [] });
    expect(api.clearPermissionsCache).toHaveBeenCalledTimes(1);
  });

  it('no limpia nada al repetir la misma sede ni sin sede', () => {
    client.setQueryData(chatKeys.clientThread('est-c'), makeSetQueryData4());

    const { rerender } = renderHook(
      ({ id }: { id: string | null }) => useChatVenueScope(id),
      { wrapper, initialProps: { id: 'est-c' as string | null } },
    );
    // El módulo recuerda la última sede entre montajes: el primer montaje ya
    // limpió lo anterior, así que aquí solo cuentan los cambios posteriores.
    api.clearPermissionsCache.mockClear();
    rerender(makeRerender2());
    rerender(makeRerender3());

    expect(client.getQueryData(chatKeys.clientThread('est-c'))).toEqual({ id: 'c' });
    expect(api.clearPermissionsCache).not.toHaveBeenCalled();
  });
});

describe('useChat: mutaciones', () => {
  it('envía y marca leído con la sede de la llamada, e invalida el hilo', async () => {
    client.setQueryData(chatKeys.clientThread(mockUseAdminChatThread), makeMockResetResponse());
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const send = renderHook(() => useSendClientChatMessage(), { wrapper });
    const read = renderHook(() => useMarkClientChatRead(mockUseAdminChatThread), { wrapper });

    await act(() =>
      send.result.current.mutateAsync(makeMutateAsync()),
    );
    await act(() => read.result.current.mutateAsync(mockMutateAsync));

    expect(api.sendClientChatMessage).toHaveBeenCalledWith('est-1', 'hola');
    expect(api.markClientChatRead).toHaveBeenCalledWith('est-1', 'm-1');
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('manda el mensaje a la sede e hilo capturados al enviar', async () => {
    client.setQueryData(chatKeys.adminInbox(mockUseAdminChatThread, 'all'), { items: [] });
    const send = renderHook(() => useSendAdminChatMessage(), { wrapper });

    await act(() =>
      send.result.current.mutateAsync(makeMutateAsync2()),
    );

    expect(api.sendAdminChatMessage).toHaveBeenCalledWith('est-1', 't-1', 'hola');
  });

  it('invalida hilo e inbox del admin con el destino de la llamada', async () => {
    client.setQueryData(chatKeys.adminInbox(mockUseAdminChatThread, 'all'), { items: [] });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const send = renderHook(() => useSendAdminChatMessage(), { wrapper });
    const read = renderHook(() => useMarkAdminChatRead(mockUseAdminChatThread, mockUseMarkAdminChatRead), { wrapper });

    await act(() =>
      send.result.current.mutateAsync(makeMutateAsync2()),
    );
    await act(() => read.result.current.mutateAsync(mockMutateAsync));

    expect(api.sendAdminChatMessage).toHaveBeenCalledWith('est-1', 't-1', 'hola');
    expect(api.markAdminChatRead).toHaveBeenCalledWith('est-1', 't-1', 'm-1');
    expect(invalidate).toHaveBeenCalledTimes(4);
  });
});
