import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiMessage } from '../../api/establishments';
import type { CompetitionStatus } from '../../api/eventos';
import { useCapabilities } from '../../auth/useCapabilities';
import { usePermissions } from '../../auth/usePermissions';
import { EventoFormDialog } from '../../components/dashboard/eventos/EventoFormDialog';
import { PlusGlyph } from '../../components/dashboard/content/ContentIcons';
import { useVenueData } from '../../dashboard/useVenueData';
import { useCompetitions, useEventSports } from '../../dashboard/useEventos';
import {
  MODALITY_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  VISIBILITY_LABEL,
  formatEventFee,
  formatEventMoment,
} from '../../eventos/model';

const STATUS_FILTERS = [
  { value: '', label: 'Todos los estados' },
  { value: 'draft', label: 'Borradores' },
  { value: 'published', label: 'Publicadas' },
  { value: 'in_progress', label: 'En juego' },
  { value: 'finished', label: 'Terminadas' },
] as const;

/**
 * Listado de competencias de la sede activa.
 *
 * La ruta se ve con `eventos:read`; crear o configurar exige además
 * `eventos:create`/`eventos:manage` y la capacidad de plan `eventos.gestionar`.
 * La API vuelve a comprobar todo: aquí solo se evita ofrecer lo que va a fallar.
 */
export function EventosPage() {
  const data = useVenueData();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const capabilities = useCapabilities(data.establishmentId ?? undefined);
  const [status, setStatus] = useState<CompetitionStatus | ''>('');
  const [sportCode, setSportCode] = useState('');
  const [formOpen, setFormOpen] = useState(false);

  const sports = useEventSports(data.establishmentId ?? undefined);
  const competitions = useCompetitions(data.establishmentId ?? undefined, {
    status: status || undefined,
    sportCode: sportCode || undefined,
  });

  const canRead = permissions.requirePermission('eventos:read', { scope: 'tenant' });
  const canCreate = permissions.requirePermission('eventos:create', { scope: 'tenant' });
  // La capacidad bloquea cuando el plan no la trae y también cuando la API no
  // publicó el contrato (404) o la lectura falló (5xx): sin confirmación no se
  // ofrece la gestión de eventos, aunque el histórico siga visible. El error de
  // lectura es recuperable con el reintento del panel.
  const capabilityKnown = Boolean(capabilities.snapshot);
  const missingCapability =
    capabilities.unverified ||
    (capabilityKnown && !capabilities.hasCapability('eventos.gestionar'));
  const canManage = canCreate && !missingCapability;

  const sportNames = useMemo(() => {
    const map = new Map<string, string>();
    (sports.data ?? []).forEach((sport) => map.set(sport.code, sport.name));
    return map;
  }, [sports.data]);

  const rows = competitions.data ?? [];

  if (!data.establishmentId) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Eventos</h2>
            <p>Necesitas una sede activa para gestionar competencias.</p>
          </div>
        </header>
      </section>
    );
  }

  if (permissions.isLoading || capabilities.isLoading) {
    return <p className="dash-empty">Comprobando tu acceso a eventos…</p>;
  }

  if (!canRead) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Eventos</h2>
            <p>Tu membresía no incluye la lectura de eventos de esta sede.</p>
          </div>
        </header>
      </section>
    );
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Eventos deportivos</h2>
          <p>
            Competencias de {data.venue?.name ?? 'la sede'}: reglas, inscripciones,
            partidos y tabla de posiciones.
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
          <button
            type="button"
            className="button button-primary button-compact"
            onClick={() => setFormOpen(true)}
            disabled={!canManage}
            title={
              !canCreate
                ? 'Tu membresía no permite crear competencias.'
                : capabilities.unverified
                  ? 'No pudimos verificar el plan de esta sede: reintenta en unos segundos.'
                  : missingCapability
                    ? 'El plan de la sede no incluye eventos deportivos.'
                    : undefined
            }
          >
            <PlusGlyph /> Nueva competencia
          </button>
        </div>
      </header>

      {missingCapability && capabilities.snapshot ? (
        <p className="dash-demo-note">
          El plan {capabilities.snapshot.plan?.name ?? 'de la sede'} no incluye la capacidad
          <strong> eventos.gestionar</strong>. Puedes consultar el histórico, pero no
          crear ni configurar competencias.
        </p>
      ) : missingCapability && capabilities.unverified ? (
        <p className="dash-demo-note">
          No pudimos verificar el plan de esta sede, así que no ofrecemos crear ni
          configurar competencias. El histórico sigue disponible: reintenta en unos
          segundos para confirmar la capacidad
          <strong> eventos.gestionar</strong>.
        </p>
      ) : null}

      <div className="dash-card">
        <div className="content-filters" role="group" aria-label="Filtros de competencias">
          <label className="evento-filter">
            <span>Estado</span>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as CompetitionStatus | '')}
            >
              {STATUS_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="evento-filter">
            <span>Deporte</span>
            <select value={sportCode} onChange={(event) => setSportCode(event.target.value)}>
              <option value="">Todos los deportes</option>
              {(sports.data ?? []).map((sport) => (
                <option key={sport.id} value={sport.code}>
                  {sport.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {competitions.isPending ? (
          <p className="content-empty">Cargando competencias…</p>
        ) : competitions.isError ? (
          <p className="content-empty">{apiMessage(competitions.error)}</p>
        ) : rows.length === 0 ? (
          <p className="content-empty">
            Todavía no hay competencias con estos filtros. Crea la primera para abrir
            la inscripción.
          </p>
        ) : (
          <div className="content-table-wrap">
            <table className="content-table" aria-label="Competencias de la sede">
              <thead>
                <tr>
                  <th scope="col">Competencia</th>
                  <th scope="col">Deporte</th>
                  <th scope="col">Modalidad</th>
                  <th scope="col">Sedes</th>
                  <th scope="col">Inscripción</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((competition) => {
                  const venues = competition.venues ?? [];
                  return (
                    <tr key={competition.id}>
                      <td>
                        <Link
                          className="content-association-value"
                          to={`/panel/eventos/${competition.id}`}
                        >
                          {competition.name}
                        </Link>
                        {competition.visibility === 'private' ? (
                          <span className="badge badge-muted">
                            {VISIBILITY_LABEL.private}
                          </span>
                        ) : null}
                      </td>
                      <td>
                        {competition.sport.name || sportNames.get(competition.sport.code) || '—'}
                      </td>
                      <td>{MODALITY_LABEL[competition.modality]}</td>
                      <td>
                        {venues.length > 0
                          ? venues.map((venue) => venue.name).join(', ')
                          : 'Sede principal'}
                      </td>
                      <td>
                        {formatEventFee(competition.registrationFeeMinor, competition.currency)}{' '}
                        {competition.currency}
                        <br />
                        <span className="content-field-hint">
                          {competition.registrationClosesAt
                            ? `Cierra ${formatEventMoment(competition.registrationClosesAt, data.timeZone)}`
                            : 'Sin cierre'}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${STATUS_BADGE[competition.status]}`}>
                          {STATUS_LABEL[competition.status]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <EventoFormDialog
        open={formOpen}
        establishmentId={data.establishmentId}
        currency={data.currency ?? 'COP'}
        sports={sports.data ?? []}
        venues={data.venues.map((venue) => ({ id: venue.id, name: venue.name }))}
        onClose={() => setFormOpen(false)}
      />
    </section>
  );
}
