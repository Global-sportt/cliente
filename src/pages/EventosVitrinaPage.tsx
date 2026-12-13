import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../api/client';
import { fetchPublicEstablishment } from '../api/establishments';
import type { CompetitionStatus } from '../api/eventos';
import { usePermissions } from '../auth/usePermissions';
import { useEventSports, usePlayerCompetitions } from '../dashboard/useEventos';
import { useVenueContext } from '../dashboard/useVenueContext';
import { formatEventFee, formatEventMoment } from '../eventos/model';

/**
 * Vitrina de eventos publicados de la sede activa.
 *
 * La API de jugador solo publica competencias `public` en estado publicado o
 * en juego. Hoy no existe un catálogo por ciudad entre sedes: la ciudad se lee
 * del perfil público de la sede y el filtro solo se aplica a lo que la API ya
 * devolvió. Los cupos se muestran como el estado real de la inscripción (abierta
 * o cerrada); la API no expone un límite de plazas.
 */
export function EventosVitrinaPage() {
  const context = useVenueContext();
  const permissions = usePermissions(context.establishmentId ?? undefined);
  const [sportCode, setSportCode] = useState('');
  const [city, setCity] = useState('');

  const venue = context.venues.find((item) => item.id === context.establishmentId);

  const profile = useQuery({
    queryKey: ['public-establishment', venue?.slug ?? 'none'],
    queryFn: () => fetchPublicEstablishment(venue!.slug),
    enabled: Boolean(venue?.slug),
    retry: shouldRetry,
  });

  const sports = useEventSports(context.establishmentId ?? undefined);
  const competitions = usePlayerCompetitions(
    context.establishmentId ?? undefined,
    sportCode || undefined,
  );

  const canRead = permissions.requirePermission('eventos:read', { scope: 'tenant' });

  const cities = useMemo(() => {
    const value = profile.data?.city?.trim();
    return value ? [value] : [];
  }, [profile.data]);

  const events = useMemo(() => {
    const rows = competitions.data ?? [];
    return rows.filter(
      (competition) =>
        (competition.visibility ?? 'public') === 'public' &&
        (competition.status === 'published' || competition.status === 'in_progress'),
    );
  }, [competitions.data]);

  function cupoLabel(status: CompetitionStatus, closesAt: string | null): string {
    if (status !== 'published') return 'Inscripción cerrada';
    if (closesAt && new Date(closesAt).getTime() < Date.now()) {
      return 'Inscripción cerrada';
    }
    return closesAt ? `Inscripción abierta hasta ${formatEventMoment(closesAt)}` : 'Inscripción abierta';
  }

  if (!context.establishmentId) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Vitrina de eventos</h2>
            <p>Elige una sede para ver sus competencias publicadas.</p>
          </div>
        </header>
      </section>
    );
  }

  if (!canRead) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Vitrina de eventos</h2>
            <p>Tu cuenta no tiene permiso para ver los eventos de esta sede.</p>
          </div>
        </header>
      </section>
    );
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Vitrina de eventos</h2>
          <p>
            Solo competencias públicas de {venue?.name ?? 'la sede'}
            {profile.data?.city ? ` · ${profile.data.city}` : ''}. El jugador entra
            con su sesión para inscribirse.
          </p>
        </div>
        <div className="dash-page-actions">
          <button
            type="button"
            className="button button-ghost button-compact"
            onClick={() => void competitions.refetch()}
            disabled={competitions.isFetching}
          >
            {competitions.isFetching ? 'Actualizando…' : 'Refrescar'}
          </button>
        </div>
      </header>

      <div className="content-filters" role="group" aria-label="Filtros de la vitrina">
        <label className="evento-filter">
          <span>Ciudad</span>
          <select value={city} onChange={(event) => setCity(event.target.value)}>
            <option value="">Todas</option>
            {cities.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="evento-filter">
          <span>Deporte</span>
          <select value={sportCode} onChange={(event) => setSportCode(event.target.value)}>
            <option value="">Todos</option>
            {(sports.data ?? []).map((sport) => (
              <option key={sport.id} value={sport.code}>
                {sport.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {city && cities.length > 0 && city !== cities[0] ? (
        <p className="content-empty">No hay eventos publicados en esa ciudad.</p>
      ) : competitions.isPending ? (
        <p className="content-empty">Cargando eventos publicados…</p>
      ) : competitions.isError ? (
        <p className="content-empty">
          No pudimos cargar la vitrina. La API exige una sesión con lectura de eventos.
        </p>
      ) : events.length === 0 ? (
        <p className="content-empty">
          No hay competencias públicas abiertas. Publica una competencia para que
          aparezca aquí.
        </p>
      ) : (
        <div className="evento-vitrina">
          {events.map((competition) => (
            <article key={competition.id} className="dash-card evento-card">
              <header>
                <p className="eyebrow">{competition.sport.name}</p>
                <h3>{competition.name}</h3>
              </header>
              <p className="content-field-hint">
                {competition.venues?.length
                  ? competition.venues.map((item) => item.name).join(' · ')
                  : (venue?.name ?? 'Sede')}
              </p>
              <dl className="evento-card-data">
                <div>
                  <dt>Inscripción</dt>
                  <dd>
                    {formatEventFee(competition.registrationFeeMinor, competition.currency)}{' '}
                    {competition.currency}
                  </dd>
                </div>
                <div>
                  <dt>Cupos</dt>
                  <dd>{cupoLabel(competition.status, competition.registrationClosesAt)}</dd>
                </div>
                <div>
                  <dt>Inicio</dt>
                  <dd>{formatEventMoment(competition.startsAt, context.timeZone)}</dd>
                </div>
                <div>
                  <dt>Premio</dt>
                  <dd>{competition.prize || 'Por definir'}</dd>
                </div>
              </dl>
              <p className="content-field-hint">
                {competition.myRegistrationStatus
                  ? 'Ya tienes una inscripción en esta competencia.'
                  : 'Inscripción en línea o en la sede.'}
              </p>
              <Link className="button button-primary" to={`/eventos/${competition.id}`}>
                Ver e inscribirme
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
