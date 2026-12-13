import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiMessage } from '../api/establishments';
import { usePermissions } from '../auth/usePermissions';
import { Alert } from '../components/Alert';
import { ChatComposer } from '../components/chat/ChatComposer';
import { ChatContextCard } from '../components/chat/ChatContextCard';
import { ChatMessageList } from '../components/chat/ChatMessageList';
import { chatReadOnlyReason, lastIncomingMessageId } from '../dashboard/chatView';
import {
  useClientChatThread,
  useMarkClientChatRead,
  useSendClientChatMessage,
} from '../dashboard/useChat';

/** Hilo general del cliente con una sede (independiente del chat por reserva). */
export function ClientChatPage() {
  const { establishmentId = '' } = useParams<{ establishmentId: string }>();
  const threadQuery = useClientChatThread(establishmentId || null);
  const send = useSendClientChatMessage();
  const markRead = useMarkClientChatRead(establishmentId || null);
  const permissions = usePermissions();
  const canSend = permissions.requirePermission('chat:send', { scope: 'own' });

  // El borrador pertenece al hilo de la sede abierta: cambiar de sede no
  // reutiliza el texto ni manda el mensaje a la conversación anterior.
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = establishmentId ? (drafts[establishmentId] ?? '') : '';

  const thread = threadQuery.data;
  const timeZone = thread?.establishment.timezone ?? 'America/Bogota';
  const readOnlyReason = thread ? chatReadOnlyReason(thread) : null;
  const markedRef = useRef<string | null>(null);
  const markReadMessage = markRead.mutate;

  // Abrir el hilo marca leído hasta el último mensaje del administrador. El
  // ref evita repetir la mutación con cada refetch del mismo mensaje.
  useEffect(() => {
    if (!thread || thread.unreadCount <= 0) return;
    const lastId = lastIncomingMessageId(thread, 'client');
    if (!lastId || markedRef.current === lastId) return;
    markedRef.current = lastId;
    markReadMessage(lastId);
  }, [thread, markReadMessage]);

  return (
    <div className="app-shell">
      <main className="app-main chat-page" aria-busy={threadQuery.isFetching}>
        <header className="chat-page-head">
          <div>
            <p className="eyebrow">Mensajes</p>
            <h1 id="chat-title">
              {thread ? thread.establishment.name : 'Hablar con el administrador'}
            </h1>
            <p>
              Conversación general con la sede, separada del chat de cada
              reserva. El contexto de tu reserva se muestra solo como
              referencia.
            </p>
          </div>
          <div className="chat-page-actions">
            <Link className="header-link" to="/cuenta/reservas">
              Mis reservas
            </Link>
            <button
              className="button button-ghost button-compact"
              type="button"
              disabled={!establishmentId || threadQuery.isFetching}
              onClick={() => void threadQuery.refetch()}
            >
              {threadQuery.isFetching ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
        </header>

        {!establishmentId ? (
          <p className="dash-form-error">Falta la sede en la dirección.</p>
        ) : null}

        {threadQuery.isPending && establishmentId ? (
          <p className="dash-empty">Cargando la conversación…</p>
        ) : null}

        {threadQuery.isError ? (
          <div className="dash-empty">
            <Alert error={threadQuery.error} />
            <p>{apiMessage(threadQuery.error)}</p>
            <button
              className="button button-ghost button-compact"
              type="button"
              onClick={() => void threadQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        ) : null}

        {thread ? (
          <>
            <ChatContextCard context={thread.context} timeZone={timeZone} />

            {readOnlyReason ? (
              <p className="chat-readonly" role="status">
                {readOnlyReason}
              </p>
            ) : null}

            <ChatMessageList
              messages={thread.messages}
              viewer="client"
              timeZone={timeZone}
            />

            {thread.readOnly || readOnlyReason ? null : canSend ? (
              <ChatComposer
                key={establishmentId || 'none'}
                draft={draft}
                onDraftChange={(value) => {
                  if (!establishmentId) return;
                  setDrafts((current) => ({
                    ...current,
                    [establishmentId]: value,
                  }));
                }}
                sending={send.isPending}
                onSend={async (body) => {
                  if (!establishmentId) return;
                  await send.mutateAsync({ establishmentId, body });
                }}
              />
            ) : (
              <p className="chat-readonly" role="status">
                No tienes permiso para responder en este hilo.
              </p>
            )}

            {send.isError ? <Alert error={send.error} /> : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
