import type { ChatMessage, ChatViewer } from '../../api/chat';
import { formatChatTimestamp, messageAuthorName } from '../../dashboard/chatView';

export function ChatMessageList({
  messages,
  viewer,
  timeZone,
}: {
  messages: ChatMessage[];
  viewer: ChatViewer;
  timeZone: string;
}) {
  if (messages.length === 0) {
    return (
      <p className="chat-empty">
        Todavía no hay mensajes. Escribe el primero para iniciar la
        conversación.
      </p>
    );
  }

  return (
    <ol className="chat-messages" aria-label="Mensajes">
      {messages.map((message, index) => {
        const own = message.senderRole === viewer;
        const previous = messages[index - 1];
        const withDate =
          !previous ||
          new Date(previous.createdAt).toDateString() !==
            new Date(message.createdAt).toDateString();

        return (
          <li
            key={message.id}
            className={`chat-message${own ? ' chat-message-own' : ''}`}
          >
            <div className="chat-message-meta">
              <strong>{own ? 'Tú' : messageAuthorName(message)}</strong>
              <time dateTime={message.createdAt}>
                {formatChatTimestamp(message.createdAt, timeZone, withDate)}
              </time>
            </div>
            <p className="chat-message-body">{message.body}</p>
            {own && message.readAt ? (
              <span className="chat-message-read">Leído</span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
