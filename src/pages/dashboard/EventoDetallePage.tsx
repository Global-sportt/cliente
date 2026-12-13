import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { apiMessage } from '../../api/establishments';
import { useCapabilities } from '../../auth/useCapabilities';
import { usePermissions } from '../../auth/usePermissions';
import { EventoCalendario } from '../../components/dashboard/eventos/EventoCalendario';
import { EventoFormDialog } from '../../components/dashboard/eventos/EventoFormDialog';
import { EventoInscripciones } from '../../components/dashboard/eventos/EventoInscripciones';
import { EventoPartidos } from '../../components/dashboard/eventos/EventoPartidos';
import { EventoTabla } from '../../components/dashboard/eventos/EventoTabla';
import { useCompetitionDetail, useEventSports } from '../../dashboard/useEventos';
import { useVenueData } from '../../dashboard/useVenueData';
import {
  MODALITY_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  VISIBILITY_LABEL,
  formatEventFee,
  formatEventMoment,
} from '../../eventos/model';

type Tab = 'inscripciones' | 'partidos' | 'tabla' | 'calendario';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'inscripciones', label: 'Inscripciones' },
  { id: 'partidos', label: 'Partidos' },
  { id: 'tabla', label: 'Tabla' },
  { id: 'calendario', label: 'Calendario' },
];

/**
 * Detalle de una competencia: configuración, operación y tabla.
 *
 * El permiso de lectura abre la pantalla; editar exige `eventos:manage` (o
 * `eventos:create`) y la capacidad `eventos.gestionar`. La API decide igual y
 * el portal no inventa permisos.
 */
export function EventoDetallePage() {
  const { competitionId } = useParams<{ competitionId: string }>();
  const data = useVenueData();
  const sports = useEventSports(data.establishmentId ?? undefined);
  const competition = useCompetitionDetail(data.establishmentId ?? undefined, competitionId);
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const capabilities = useCapabilities(data.establishmentId ?? undefined);
  const [tab, setTab] = useState<Tab>('inscripciones');
  const [editOpen, setEditOpen] = useState(false);

  const canRead = permissions.requirePermission('eventos:read', { scope: 'tenant' });
  const canCreate = permissions.requirePermission('eventos:create', { scope: 'tenant' });
  const canManagePermission = permissions.requirePermission('eventos:manage', {
    scope: 'tenant',
  });
  const capabilityKnown = Boolean(capabilities.snapshot);
  // Sin plan verificado (404 sin publicar o 5xx) no se ofrecen los controles de
  // gestión: la pantalla de solo lectura sigue disponible.
  const missingCapability =
    capabilities.unverified ||
    (capabilityKnown && !capabilities.hasCapability('eventos.gestionar'));
  const canManage = (canCreate || canManagePermission) && !missingCapability;

  if (!data.establishmentId) {
    return <p className="dash-empty">No hay una sede activa.</p>;
  }

  if (competition.isPending) {
    return <p className="dash-empty">Cargando la competencia…</p>;
  }

  if (competition.isError || !competition.data) {
    return (
      <section className="dash-page">
        <header className="dash-page-head">
          <div>
            <h2>Competencia no disponible</h2>
            <p>{apiMessage(competition.error) || 'No encontramos esta competencia.'}</p>
          </div>
        </header>
        <Link className="button button-ghost" to="/panel/eventos">
          Volver a eventos
        </Link>
      </section>
    );
  }

  const detail = competition.data;
  const refreshDetail = () => void competition.refetch();

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <p className="content-field-hint">
            <Link to="/panel/eventos">Eventos</Link> / {detail.sport.name}
          </p>
          <h2>{detail.name}</h2>
          <p>
            <span className={`badge ${STATUS_BADGE[detail.status]}`}>
              {STATUS_LABEL[detail.status]}
            </span>{' '}
            {MODALITY_LABEL[detail.modality]} ·{' '}
            {VISIBILITY_LABEL[detail.visibility ?? 'public']} ·{' '}
            {formatEventFee(detail.registrationFeeMinor, detail.currency)} {detail.currency}
          </p>
        </div>
        <div className="dash-page-actions">
          <button
            type="button"
            className="button button-ghost button-compact"
            onClick={refreshDetail}
            disabled={competition.isFetching}
          >
            {competition.isFetching ? 'Actualizando…' : 'Refrescar'}
          </button>
          {canManage ? (
            <button
              type="button"
              className="button button-primary button-compact"
              onClick={() => setEditOpen(true)}
            >
              Configurar
            </button>
          ) : null}
        </div>
      </header>

      {missingCapability ? (
        <p className="dash-demo-note">
          {capabilities.unverified
            ? 'No pudimos verificar el plan de esta sede; la competencia se puede consultar, pero no operar.'
            : 'El plan de la sede no incluye eventos deportivos; la competencia se puede consultar, pero no operar.'}
        </p>
      ) : null}

      <div className="dash-card evento-summary">
        <div className="evento-summary-grid">
          <div>
            <span className="content-field-hint">Deporte</span>
            <strong>{detail.sport.name}</strong>
          </div>
          <div>
            <span className="content-field-hint">Sedes</span>
            <strong>
              {(detail.venues ?? []).map((venue) => venue.name).join(', ') ||
                data.venue?.name ||
                'Sede principal'}
            </strong>
          </div>
          <div>
            <span className="content-field-hint">Duración de partido</span>
            <strong>{detail.matchDurationMinutes ?? '—'} min</strong>
          </div>
          <div>
            <span className="content-field-hint">Cierre de inscripción</span>
            <strong>{formatEventMoment(detail.registrationClosesAt, data.timeZone)}</strong>
          </div>
          <div>
            <span className="content-field-hint">Fechas</span>
            <strong>
              {formatEventMoment(detail.startsAt, data.timeZone)} →{' '}
              {formatEventMoment(detail.endsAt, data.timeZone)}
            </strong>
          </div>
          <div>
            <span className="content-field-hint">Premio</span>
            <strong>{detail.prize || '—'}</strong>
          </div>
          <div>
            <span className="content-field-hint">Fases</span>
            <strong>{detail.phases.length > 0 ? detail.phases.join(' · ') : '—'}</strong>
          </div>
          <div>
            <span className="content-field-hint">Desempates</span>
            <strong>
              {detail.tiebreakCriteria.length > 0
                ? detail.tiebreakCriteria.join(' → ')
                : '—'}
            </strong>
          </div>
          <div>
            <span className="content-field-hint">Equipos / inscripciones / partidos</span>
            <strong>
              {detail.teamsCount} · {detail.registrationsCount} · {detail.matchesCount}
            </strong>
          </div>
        </div>
        {detail.rules ? <p className="evento-rules">{detail.rules}</p> : null}
      </div>

      <div className="content-filters" role="tablist" aria-label="Secciones de la competencia">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? 'is-active' : undefined}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="dash-card" role="tabpanel">
        {tab === 'inscripciones' ? (
          <EventoInscripciones
            establishmentId={data.establishmentId}
            competition={detail}
            canManage={canManage}
            onChanged={refreshDetail}
          />
        ) : null}
        {tab === 'partidos' ? (
          <EventoPartidos
            establishmentId={data.establishmentId}
            competitionId={detail.id}
            sport={detail.sport}
            canManage={canManage}
            onChanged={refreshDetail}
          />
        ) : null}
        {tab === 'tabla' ? (
          <EventoTabla
            establishmentId={data.establishmentId}
            competitionId={detail.id}
            sport={detail.sport}
            canRead={canRead}
          />
        ) : null}
        {tab === 'calendario' ? (
          <EventoCalendario
            establishmentId={data.establishmentId}
            competition={detail}
            canManage={canManage}
          />
        ) : null}
      </div>

      <EventoFormDialog
        open={editOpen}
        establishmentId={data.establishmentId}
        currency={data.currency ?? detail.currency}
        sports={sports.data ?? []}
        venues={data.venues.map((venue) => ({ id: venue.id, name: venue.name }))}
        competition={detail}
        onClose={() => setEditOpen(false)}
      />
    </section>
  );
}
