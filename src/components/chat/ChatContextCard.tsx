import type { ChatBookingContext } from '../../api/chat';
import { STATUS_LABEL } from '../../dashboard/bookingView';
import { chatPaymentLabel } from '../../dashboard/chatView';
import { formatMinor } from '../../dashboard/model';
import { formatClock } from '../../dashboard/venueTime';

/** Contexto de solo lectura que acompaña al hilo general. */
export function ChatContextCard({
  context,
  timeZone,
}: {
  context: ChatBookingContext | null;
  timeZone: string;
}) {
  if (!context) {
    return (
      <p className="chat-context-empty">
        Todavía no hay reservas de este cliente en la sede. El contexto
        aparecerá cuando exista una.
      </p>
    );
  }

  const dateLabel = new Intl.DateTimeFormat('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(new Date(context.startsAt));
  const date = dateLabel.charAt(0).toUpperCase() + dateLabel.slice(1);
  const time = `${formatClock(context.startsAt, timeZone)} – ${formatClock(
    context.endsAt,
    timeZone,
  )}`;

  return (
    <section className="chat-context" aria-label="Contexto de la reserva">
      <div className="chat-context-head">
        <h3>Reserva {context.publicCode}</h3>
        <span className={`chat-status chat-status-${context.status}`}>
          {STATUS_LABEL[context.status] ?? context.status}
        </span>
      </div>
      <dl className="chat-context-grid">
        <div>
          <dt>Cancha</dt>
          <dd>{context.space.name || 'Cancha'}</dd>
        </div>
        <div>
          <dt>Fecha</dt>
          <dd>{date}</dd>
        </div>
        <div>
          <dt>Horario</dt>
          <dd>{time}</dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{STATUS_LABEL[context.status] ?? context.status}</dd>
        </div>
        <div>
          <dt>Pago</dt>
          <dd>
            {chatPaymentLabel(context)}
            {context.totalMinor ? ` · ${formatMinor(context.totalMinor, context.currency)}` : ''}
          </dd>
        </div>
      </dl>
    </section>
  );
}
