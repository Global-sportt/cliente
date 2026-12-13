import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../api/client';
import { apiMessage } from '../api/establishments';
import { fetchPublicEvent } from '../api/publicEvents';
import { useOptionalAuth } from '../auth/AuthProvider';
import { SITE_NAME, usePageMeta } from '../lib/seo';
import {
  PUBLIC_EVENTS_PATH,
  eventRegistrationLabel,
  eventScheduleLabel,
  eventSlotsLabel,
  publicEventCta,
  publicEventPath,
} from '../public/eventos';

/**
 * La API responde 404 cuando el evento no es visible y 400 cuando el id no
 * tiene formato UUID (`ParseUUIDPipe`). Ambos casos son «no hay ficha».
 */
function isUnavailable(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.status === 404 || error.status === 400)
  );
}

/**
 * Ficha pública de un evento (m3ah).
 *
 * Lee `GET /public/events/:id` y muestra fecha, sede, cupos e inscripción tal
 * como los publica la API. El CTA no abre datos privados: sin sesión pide login
 * guardando esta ficha como destino y, con sesión, enlaza el flujo real de
 * inscripción del portal (`/eventos/:id`).
 */
export function PublicEventoDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const auth = useOptionalAuth();
  const query = useQuery({
    queryKey: ['public-event', eventId],
    queryFn: () => fetchPublicEvent(eventId!),
    enabled: Boolean(eventId),
    retry: (count, error) => !isUnavailable(error) && count < 1,
  });

  const event = query.data;
  const notFound = !eventId || (query.isError && isUnavailable(query.error));
  const authenticated = auth?.status === 'authenticated';
  const cta = event ? publicEventCta(event, authenticated) : null;

  usePageMeta({
    title: notFound
      ? `No encontramos este evento | ${SITE_NAME}`
      : event
        ? `${event.name} · ${event.establishment.name} | ${SITE_NAME}`
        : `Evento deportivo | ${SITE_NAME}`,
    description: event
      ? `${event.name}, ${event.sport} en ${event.establishment.name}${
          event.establishment.city ? ` (${event.establishment.city})` : ''
        }. Fecha, cupos e inscripción.`
      : 'Ficha pública de un evento deportivo en Global Sport.',
    canonicalPath: event ? publicEventPath(event.id) : undefined,
    noindex: notFound || !event,
  });

  if (notFound) {
    return (
      <div className="site-page geo-page">
        <section className="geo-empty">
          <p className="eyebrow">404</p>
          <h1>No encontramos este evento</h1>
          <p>
            El evento no existe o la sede ya no lo publica. Consulta los eventos
            abiertos para ver las opciones vigentes.
          </p>
          <Link className="button button-primary" to={PUBLIC_EVENTS_PATH}>
            Ver todos los eventos
          </Link>
        </section>
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className="site-page geo-page">
        <p className="geo-loading" role="status">
          Cargando el evento…
        </p>
      </div>
    );
  }

  if (query.isError || !event) {
    return (
      <div className="site-page geo-page">
        <div className="geo-error">
          <h1>Evento no disponible</h1>
          <p>{apiMessage(query.error)}</p>
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void query.refetch()}
          >
            Reintentar
          </button>
          <Link className="button button-ghost" to={PUBLIC_EVENTS_PATH}>
            Ver todos los eventos
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="site-page geo-page">
      <nav aria-label="Migas de pan">
        <Link className="text-link" to={PUBLIC_EVENTS_PATH}>
          ← Eventos
        </Link>
      </nav>

      <section className="geo-hero">
        <p className="eyebrow">{event.sport}</p>
        <h1>{event.name}</h1>
        <p className="geo-hero-lede">
          {event.establishment.name}
          {event.establishment.city ? ` · ${event.establishment.city}` : ''}
        </p>
      </section>

      <section className="dash-card" aria-labelledby="evento-detalle-datos">
        <h2 id="evento-detalle-datos" className="content-card-title">
          Datos del evento
        </h2>
        <dl className="evento-summary-grid">
          <div>
            <dt className="content-field-hint">Fecha</dt>
            <dd>
              <time dateTime={event.startsAt ?? undefined}>
                {eventScheduleLabel(event.startsAt, event.endsAt)}
              </time>
            </dd>
          </div>
          <div>
            <dt className="content-field-hint">Sede</dt>
            <dd>
              <Link
                className="text-link"
                to={`/sedes/${encodeURIComponent(event.establishment.slug)}`}
              >
                {event.establishment.name}
              </Link>
              {event.establishment.city ? ` · ${event.establishment.city}` : ''}
            </dd>
          </div>
          <div>
            <dt className="content-field-hint">Cupos</dt>
            <dd>{eventSlotsLabel(event.remainingSlots)}</dd>
          </div>
          <div>
            <dt className="content-field-hint">Inscripción</dt>
            <dd>
              {eventRegistrationLabel(
                event.registrationOpen,
                event.remainingSlots,
              )}
            </dd>
          </div>
        </dl>
      </section>

      <section className="dash-card" aria-labelledby="evento-detalle-inscripcion">
        <h2 id="evento-detalle-inscripcion" className="content-card-title">
          Inscripción
        </h2>
        {cta?.kind === 'closed' ? (
          <p className="content-field-hint">{cta.label}. Consulta otros eventos abiertos.</p>
        ) : (
          <>
            <p className="content-field-hint">
              {authenticated
                ? 'Continúa en tu cuenta para completar la inscripción en el portal de eventos.'
                : 'La inscripción se completa con tu cuenta. Después de entrar volverás a este evento.'}
            </p>
            {cta ? (
              <Link
                className="button button-primary"
                to={cta.to}
                {...(cta.kind === 'login' ? { state: cta.state } : {})}
              >
                {cta.label}
              </Link>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
