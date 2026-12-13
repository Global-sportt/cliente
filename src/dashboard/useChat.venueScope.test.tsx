/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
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

vi.mock('../api/chat', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/chat')>();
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

vi.mock('../api/permissionsCache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/permissionsCache')>();
  return { ...actual, clearPermissionsCache: api.clearPermissionsCache };
});

import { chatKeys } from '../api/chat';
import {
  useAdminChatThread,
  useAdminChatThreads,
  useChatVenueScope,
  useClientChatThread,
  useMarkAdminChatRead,
  useMarkClientChatRead,
  useSendAdminChatMessage,
  useSendClientChatMessage,
} from './useChat';

let client: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
  return createElement(QueryClientProvider, { client }, children);
}

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  api.fetchClientChatThread.mockReset().mockResolvedValue({ id: 't-1' });
  api.fetchAdminChatThreads.mockReset().mockResolvedValue([]);
  api.fetchAdminChatThread.mockReset().mockResolvedValue({ id: 't-1' });
  api.sendClientChatMessage.mockReset().mockResolvedValue({ id: 'm-1' });
  api.markClientChatRead.mockReset().mockResolvedValue(undefined);
  api.sendAdminChatMessage.mockReset().mockResolvedValue({ id: 'm-1' });
  api.markAdminChatRead.mockReset().mockResolvedValue(undefined);
  api.clearPermissionsCache.mockReset();
});

describe('useChat: consultas sin sede', () => {
  it('no pide hilos sin sede activa', () => {
    const clientThread = renderHook(() => useClientChatThread(null), { wrapper });
    const inbox = renderHook(() => useAdminChatThreads(null, 'all'), { wrapper });
    const adminThread = renderHook(() => useAdminChatThread('est-1', null), {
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
    client.setQueryData(chatKeys.clientThread('est-a'), { id: 'a' });
    client.setQueryData(chatKeys.clientThread('est-b'), { id: 'b' });
    client.setQueryData(['bookings', 'est-a'], { items: [] });

    const { rerender } = renderHook(
      ({ id }: { id: string | null }) => useChatVenueScope(id),
      { wrapper, initialProps: { id: 'est-a' as string | null } },
    );

    rerender({ id: 'est-b' });

    expect(client.getQueryData(chatKeys.clientThread('est-a'))).toBeUndefined();
    expect(client.getQueryData(chatKeys.clientThread('est-b'))).toEqual({ id: 'b' });
    expect(client.getQueryData(['bookings', 'est-a'])).toEqual({ items: [] });
    expect(api.clearPermissionsCache).toHaveBeenCalledTimes(1);
  });

  it('no limpia nada al repetir la misma sede ni sin sede', () => {
    client.setQueryData(chatKeys.clientThread('est-c'), { id: 'c' });

    const { rerender } = renderHook(
      ({ id }: { id: string | null }) => useChatVenueScope(id),
      { wrapper, initialProps: { id: 'est-c' as string | null } },
    );
    // El módulo recuerda la última sede entre montajes: el primer montaje ya
    // limpió lo anterior, así que aquí solo cuentan los cambios posteriores.
    api.clearPermissionsCache.mockClear();
    rerender({ id: 'est-c' });
    rerender({ id: null });

    expect(client.getQueryData(chatKeys.clientThread('est-c'))).toEqual({ id: 'c' });
    expect(api.clearPermissionsCache).not.toHaveBeenCalled();
  });
});

describe('useChat: mutaciones', () => {
  it('envía y marca leído con sede, e invalida el hilo', async () => {
    client.setQueryData(chatKeys.clientThread('est-1'), { id: 't-1' });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const send = renderHook(() => useSendClientChatMessage('est-1'), { wrapper });
    const read = renderHook(() => useMarkClientChatRead('est-1'), { wrapper });

    await act(() => send.result.current.mutateAsync('hola'));
    await act(() => read.result.current.mutateAsync('m-1'));

    expect(api.sendClientChatMessage).toHaveBeenCalledWith('est-1', 'hola');
    expect(api.markClientChatRead).toHaveBeenCalledWith('est-1', 'm-1');
    expect(invalidate).toHaveBeenCalledTimes(2);
  });

  it('no invalida nada si la sede se pierde antes del éxito', async () => {
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const send = renderHook(() => useSendClientChatMessage(null), { wrapper });
    const read = renderHook(() => useMarkClientChatRead(null), { wrapper });

    await act(() => send.result.current.mutateAsync('hola'));
    await act(() => read.result.current.mutateAsync('m-1'));

    expect(invalidate).not.toHaveBeenCalled();
  });

  it('invalida hilo e inbox del admin, y respeta la sede ausente', async () => {
    client.setQueryData(chatKeys.adminInbox('est-1', 'all'), { items: [] });
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    const send = renderHook(() => useSendAdminChatMessage('est-1', 't-1'), {
      wrapper,
    });
    const read = renderHook(() => useMarkAdminChatRead('est-1', 't-1'), { wrapper });

    await act(() => send.result.current.mutateAsync('hola'));
    await act(() => read.result.current.mutateAsync('m-1'));

    expect(api.sendAdminChatMessage).toHaveBeenCalledWith('est-1', 't-1', 'hola');
    expect(api.markAdminChatRead).toHaveBeenCalledWith('est-1', 't-1', 'm-1');
    expect(invalidate).toHaveBeenCalledTimes(4);

    invalidate.mockClear();
    const orphanSend = renderHook(() => useSendAdminChatMessage(null, 't-1'), {
      wrapper,
    });
    await act(() => orphanSend.result.current.mutateAsync('hola'));
    expect(invalidate).not.toHaveBeenCalled();
    await waitFor(() => expect(orphanSend.result.current.isSuccess).toBe(true));
  });
});
