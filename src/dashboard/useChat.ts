import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  chatKeys,
  fetchAdminChatThread,
  fetchAdminChatThreads,
  fetchClientChatThread,
  markAdminChatRead,
  markClientChatRead,
  sendAdminChatMessage,
  sendClientChatMessage,
} from '../api/chat';
import { shouldRetry } from '../api/client';
import { clearPermissionsCache } from '../api/permissionsCache';

/**
 * Al cambiar de sede se borran los hilos de la sede anterior y la caché de
 * permisos. La última sede se recuerda a nivel de módulo: el cambio puede
 * ocurrir en otra pantalla del panel y la bandeja debe enterarse al montarse.
 * Las claves llevan el `establishmentId` en la posición 2, así que solo se
 * descartan las consultas de otras sedes.
 */
let lastChatVenueId: string | null = null;

export function useChatVenueScope(establishmentId: string | null): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!establishmentId) return;

    if (lastChatVenueId !== null && lastChatVenueId !== establishmentId) {
      queryClient.removeQueries({
        predicate: (query) =>
          query.queryKey[0] === 'chat' &&
          query.queryKey[2] !== undefined &&
          query.queryKey[2] !== establishmentId,
      });
      clearPermissionsCache();
    }

    lastChatVenueId = establishmentId;
  }, [establishmentId, queryClient]);
}

export function useClientChatThread(establishmentId: string | null) {
  return useQuery({
    queryKey: chatKeys.clientThread(establishmentId ?? 'none'),
    queryFn: () => fetchClientChatThread(establishmentId!),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
    staleTime: 15_000,
  });
}

export function useAdminChatThreads(
  establishmentId: string | null,
  filter: 'pending' | 'all',
) {
  return useQuery({
    queryKey: chatKeys.adminInbox(establishmentId ?? 'none', filter),
    queryFn: () => fetchAdminChatThreads(establishmentId!, { filter }),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
    staleTime: 15_000,
  });
}

export function useAdminChatThread(
  establishmentId: string | null,
  threadId: string | null,
) {
  return useQuery({
    queryKey: chatKeys.adminThread(
      establishmentId ?? 'none',
      threadId ?? 'none',
    ),
    queryFn: () => fetchAdminChatThread(establishmentId!, threadId!),
    enabled: Boolean(establishmentId && threadId),
    retry: shouldRetry,
    staleTime: 15_000,
  });
}

export interface SendClientChatMessageInput {
  establishmentId: string;
  body: string;
}

export function useSendClientChatMessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ establishmentId, body }: SendClientChatMessageInput) =>
      sendClientChatMessage(establishmentId, body),
    onSuccess: (_message, { establishmentId }) => {
      void queryClient.invalidateQueries({
        queryKey: chatKeys.clientThread(establishmentId),
      });
    },
  });
}

export function useMarkClientChatRead(establishmentId: string | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (lastMessageId: string) =>
      markClientChatRead(establishmentId!, lastMessageId),
    onSuccess: () => {
      if (!establishmentId) return;
      void queryClient.invalidateQueries({
        queryKey: chatKeys.clientThread(establishmentId),
      });
    },
  });
}

export interface SendAdminChatMessageInput {
  establishmentId: string;
  threadId: string;
  body: string;
}

export function useSendAdminChatMessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ establishmentId, threadId, body }: SendAdminChatMessageInput) =>
      sendAdminChatMessage(establishmentId, threadId, body),
    onSuccess: (_message, { establishmentId, threadId }) => {
      void queryClient.invalidateQueries({
        queryKey: chatKeys.adminThread(establishmentId, threadId),
      });
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'chat' &&
          query.queryKey[1] === 'inbox' &&
          query.queryKey[2] === establishmentId,
      });
    },
  });
}

export function useMarkAdminChatRead(
  establishmentId: string | null,
  threadId: string | null,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (lastMessageId: string) =>
      markAdminChatRead(establishmentId!, threadId!, lastMessageId),
    onSuccess: () => {
      if (!establishmentId) return;
      void queryClient.invalidateQueries({
        queryKey: chatKeys.adminThread(establishmentId, threadId ?? 'none'),
      });
      void queryClient.invalidateQueries({
        predicate: (query) =>
          query.queryKey[0] === 'chat' &&
          query.queryKey[1] === 'inbox' &&
          query.queryKey[2] === establishmentId,
      });
    },
  });
}
