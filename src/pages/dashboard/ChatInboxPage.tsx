import { useEffect, useRef, useState } from 'react';
import { apiMessage } from '../../api/establishments';
import { usePermissions } from '../../auth/usePermissions';
import { Alert } from '../../components/Alert';
import { ChatComposer } from '../../components/chat/ChatComposer';
import { ChatContextCard } from '../../components/chat/ChatContextCard';
import { ChatMessageList } from '../../components/chat/ChatMessageList';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { STATUS_LABEL } from '../../dashboard/bookingView';
import {
  chatReadOnlyReason,
  formatChatTimestamp,
  lastIncomingMessageId,
} from '../../dashboard/chatView';
import {
  useAdminChatThread,
  useAdminChatThreads,
  useChatVenueScope,
  useMarkAdminChatRead,
  useSendAdminChatMessage,
} from '../../dashboard/useChat';
import { useVenueContext } from '../../dashboard/useVenueContext';

/**
 * Bandeja del administrador: hilos generales de su sede, con el contexto de la
 * última reserva del cliente. Al cambiar de sede se descartan los hilos y la
 * caché de permisos de la sede anterior.
 */
export function ChatInboxPage() {
  const venue = useVenueContext();
  const establishmentId = venue.establishmentId;
  useChatVenueScope(establishmentId);

  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Cada hilo conserva su propio borrador: cambiar de conversación no arrastra
  // el texto (ni el destino) del hilo anterior.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const listQuery = useAdminChatThreads(establishmentId, filter);
  const threadQuery = useAdminChatThread(establishmentId, selectedId);
  const send = useSendAdminChatMessage();
  const markRead = useMarkAdminChatRead(establishmentId, selectedId);
  const permissions = usePermissions(establishmentId ?? undefined);
  const canRead = permissions.requirePermission('chat:read', {
    scope: 'tenant',
  });
  const canReply = permissions.requirePermission('chat:send', {
    scope: 'tenant',
  });

  const thread = threadQuery.data;
  const timeZone = thread?.establishment.timezone ?? 'America/Bogota';
  const readOnlyReason = thread ? chatReadOnlyReason(thread) : null;
  const markedRef = useRef<string | null>(null);
  const markReadMessage = markRead.mutate;

  useEffect(() => {
    setSelectedId(null);
    setDrafts({});
  }, [establishmentId]);

  // Abrir el hilo marca leído hasta el último mensaje del cliente.
  useEffect(() => {
    if (!thread || thread.unreadCount <= 0) return;
    const lastId = lastIncomingMessageId(thread, 'admin');
    if (!lastId || markedRef.current === lastId) return;
    markedRef.current = lastId;
    markReadMessage(lastId);
  }, [thread, markReadMessage]);

  const refreshing = listQuery.isFetching || threadQuery.isFetching;
  const refresh = () => {
    void listQuery.refetch();
    if (selectedId) void threadQuery.refetch();
  };

  if (permissions.isLoading) {
    return <p className="dash-empty">Comprobando tu acceso…</p>;
  }

  if (!canRead) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <h2>Mensajes</h2>
        </header>
        <p className="dash-empty">
          No tienes permiso para ver las conversaciones de esta sede.
        </p>
      </section>
    );
  }

  return (
    <section className="dash-page chat-inbox">
      <header className="dash-page-head">
        <div>
          <h2>Mensajes</h2>
          <p>
            Consultas de tus clientes con el contexto de su última reserva.
            Responde desde aquí; los hilos de reservas cerradas o canceladas
            quedan en solo lectura.
          </p>
        </div>
        <div className="dash-notice-head-actions">
          <VenueSwitch />
          <button
            className="dash-status-btn"
            type="button"
            disabled={!establishmentId || refreshing}
            onClick={refresh}
          >
            {refreshing ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
      </header>

      {venue.pendingEstablishments ? (
        <p className="dash-empty">Cargando tu sede…</p>
      ) : null}

      {!venue.pendingEstablishments && !establishmentId ? (
        <p className="dash-empty">No administras una sede activa.</p>
      ) : null}

      {establishmentId ? (
        <div className="chat-inbox-filter" role="group" aria-label="Filtro de conversaciones">
          <button
            type="button"
            className="chat-filter-chip"
            aria-pressed={filter === 'pending'}
            onClick={() => setFilter('pending')}
          >
            Pendientes
          </button>
          <button
            type="button"
            className="chat-filter-chip"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
          >
            Todas
          </button>
        </div>
      ) : null}

      {listQuery.isPending && establishmentId ? (
        <p className="dash-empty">Cargando conversaciones…</p>
      ) : null}

      {listQuery.isError ? (
        <div className="dash-empty">
          <Alert error={listQuery.error} />
          <p>{apiMessage(listQuery.error)}</p>
          <button
            className="button button-ghost button-compact"
            type="button"
            onClick={() => void listQuery.refetch()}
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {establishmentId && listQuery.isSuccess ? (
        <div className="chat-inbox-grid">
          <section aria-label="Conversaciones" className="chat-inbox-list-panel">
            {listQuery.data.length === 0 ? (
              <p className="dash-empty">
                {filter === 'pending'
                  ? 'No hay conversaciones pendientes de respuesta.'
                  : 'Todavía no hay conversaciones en esta sede.'}
              </p>
            ) : (
              <ul className="chat-thread-list">
                {listQuery.data.map((item) => {
                  const selected = item.id === selectedId;
                  const schedule = item.context?.startsAt
                    ? formatChatTimestamp(
                        item.context.startsAt,
                        item.establishment.timezone,
                        true,
                      )
                    : null;

                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        className={`chat-thread-item${selected ? ' is-selected' : ''}`}
                        aria-pressed={selected}
                        onClick={() => setSelectedId(item.id)}
                      >
                        <span className="chat-thread-main">
                          <strong>{item.client.displayName ?? 'Cliente'}</strong>
                          <span>{item.lastMessage?.body ?? 'Sin mensajes'}</span>
                          {item.context ? (
                            <span className="chat-thread-context">
                              {item.context.space.name} ·{' '}
                              {STATUS_LABEL[item.context.status] ??
                                item.context.status}
                              {schedule ? ` · ${schedule}` : ''}
                            </span>
                          ) : null}
                        </span>
                        <span className="chat-thread-side">
                          {item.unreadCount > 0 ? (
                            <span
                              className="chat-unread"
                              aria-label={`${item.unreadCount} sin leer`}
                            >
                              {item.unreadCount}
                            </span>
                          ) : null}
                          {item.updatedAt ? (
                            <time dateTime={item.updatedAt}>
                              {formatChatTimestamp(
                                item.updatedAt,
                                item.establishment.timezone,
                                true,
                              )}
                            </time>
                          ) : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-label="Conversación" className="chat-inbox-detail">
            {!selectedId ? (
              <p className="dash-empty">
                Elige una conversación para ver los mensajes y responder.
              </p>
            ) : null}

            {selectedId && threadQuery.isPending ? (
              <p className="dash-empty">Cargando la conversación…</p>
            ) : null}

            {selectedId && threadQuery.isError ? (
              <div className="dash-empty">
                <Alert error={threadQuery.error} />
                <p>{apiMessage(threadQuery.error)}</p>
              </div>
            ) : null}

            {thread ? (
              <>
                <header className="chat-inbox-thread-head">
                  <div>
                    <h3>{thread.client.displayName ?? 'Cliente'}</h3>
                    <p>{thread.establishment.name}</p>
                  </div>
                  <span className={`chat-status chat-status-${thread.status}`}>
                    {thread.status === 'closed' ? 'Cerrada' : 'Abierta'}
                  </span>
                </header>

                <ChatContextCard context={thread.context} timeZone={timeZone} />

                {readOnlyReason ? (
                  <p className="chat-readonly" role="status">
                    {readOnlyReason}
                  </p>
                ) : null}

                <ChatMessageList
                  messages={thread.messages}
                  viewer="admin"
                  timeZone={timeZone}
                />

                {thread.readOnly || readOnlyReason ? null : canReply ? (
                  <ChatComposer
                    key={thread.id ?? selectedId ?? 'none'}
                    draft={drafts[thread.id ?? selectedId ?? 'none'] ?? ''}
                    onDraftChange={(value) => {
                      const threadId = thread.id ?? selectedId;
                      if (!threadId) return;
                      setDrafts((current) => ({ ...current, [threadId]: value }));
                    }}
                    sending={send.isPending}
                    onSend={async (body) => {
                      const threadId = thread.id ?? selectedId;
                      if (!establishmentId || !threadId) return;
                      await send.mutateAsync({
                        establishmentId,
                        threadId,
                        body,
                      });
                    }}
                  />
                ) : (
                  <p className="chat-readonly" role="status">
                    No tienes permiso para responder en esta sede.
                  </p>
                )}

                {send.isError ? <Alert error={send.error} /> : null}
              </>
            ) : null}
          </section>
        </div>
      ) : null}
    </section>
  );
}
