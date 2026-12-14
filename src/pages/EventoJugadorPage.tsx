import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry, currentSessionVersion } from '../api/client';
import { apiMessage } from '../api/establishments';
import {
  createTeam,
  fetchMyRegistrations,
  fetchPlayerCompetition,
  fetchPlayerTeams,
  fetchTeamJoinRequests,
  joinTeam,
  registerIndividual,
  resolveTeamJoinRequest,
  startRegistrationCardPayment,
  type MyRegistration,
  type Team,
} from '../api/eventos';
import { Alert } from '../components/Alert';
import { useToast } from '../components/ToastProvider';
import { openDavipayCheckout } from '../lib/davipayCheckout';
import {
  MODALITY_LABEL,
  REGISTRATION_LABEL,
  formatEventFee,
  formatEventMoment,
} from '../eventos/model';

function registrationFor(
  registrations: MyRegistration[] | undefined,
  competitionId: string,
): MyRegistration | undefined {
  return (registrations ?? []).find((item) => item.competitionId === competitionId);
}

/**
 * Página del jugador para una competencia publicada.
 *
 * Solo usa las rutas del jugador: inscribirse, crear o unirse a un equipo y
 * pagar con tarjeta mediante la sesión de DaviPay que devuelve la API. El pago
 * en efectivo/transferencia se registra en la sede; aquí no se simula.
 */
export function EventoJugadorPage() {
  const { competitionId } = useParams<{ competitionId: string }>();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [teamName, setTeamName] = useState('');
  const [teamVisibility, setTeamVisibility] = useState<'public' | 'private'>('public');
  const [error, setError] = useState<unknown>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [openRequestsFor, setOpenRequestsFor] = useState<string | null>(null);

  const competition = useQuery({
    queryKey: ['eventos', 'jugador', 'competencia', competitionId],
    queryFn: () => fetchPlayerCompetition(competitionId!),
    enabled: Boolean(competitionId),
    retry: shouldRetry,
  });

  const mine = useQuery({
    queryKey: ['eventos', 'jugador', 'inscripciones'],
    queryFn: fetchMyRegistrations,
    retry: shouldRetry,
  });

  const teams = useQuery({
    queryKey: ['eventos', 'jugador', 'equipos', competitionId],
    queryFn: () => fetchPlayerTeams(competitionId!),
    enabled: Boolean(competitionId && competition.data?.modality === 'teams'),
    retry: shouldRetry,
  });

  const requests = useQuery({
    queryKey: ['eventos', 'jugador', 'solicitudes', openRequestsFor],
    queryFn: () => fetchTeamJoinRequests(openRequestsFor!),
    enabled: Boolean(openRequestsFor),
    retry: shouldRetry,
  });

  const myRegistration = registrationFor(mine.data, competitionId ?? '');
  const open = competition.data?.status === 'published';

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: ['eventos', 'jugador'],
    });
  };

  const register = useMutation({
    mutationFn: () => registerIndividual(competitionId!),
    onSuccess: async () => {
      await refresh();
      toast.success({
        title: 'Inscripción creada',
        message: 'Revisa el estado del pago para confirmar tu plaza.',
      });
    },
    onError: (failure) => setError(failure),
  });

  const newTeam = useMutation({
    mutationFn: () =>
      createTeam(competitionId!, { name: teamName.trim(), visibility: teamVisibility }),
    onSuccess: async () => {
      setTeamName('');
      await refresh();
      toast.success({
        title: 'Equipo creado',
        message: 'Quedaste como líder y tu inscripción ya existe.',
      });
    },
    onError: (failure) => setError(failure),
  });

  const join = useMutation({
    mutationFn: (teamId: string) => joinTeam(teamId),
    onSuccess: async (result) => {
      await refresh();
      toast.success({
        title: result.status === 'joined' ? 'Te uniste al equipo' : 'Solicitud enviada',
        message:
          result.status === 'joined'
            ? 'Ya eres integrante.'
            : 'El líder del equipo debe aprobar tu ingreso.',
      });
    },
    onError: (failure) => setError(failure),
  });

  const resolve = useMutation({
    mutationFn: (input: { requestId: string; status: 'approved' | 'rejected' }) =>
      resolveTeamJoinRequest(openRequestsFor!, input.requestId, input.status),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: ['eventos', 'jugador', 'solicitudes', openRequestsFor],
      });
      toast.success({
        title: 'Solicitud resuelta',
        message: 'El jugador verá el resultado en su equipo.',
      });
    },
    onError: (failure) => setError(failure),
  });

  const card = useMutation({
    mutationFn: (registrationId: string) => startRegistrationCardPayment(registrationId),
    onSuccess: async (result) => {
      // Si el jugador cerró sesión mientras cargaba el script, la pasarela no
      // se abrió: no hay pago que anunciar ni inscripción que refrescar.
      const opened = await openDavipayCheckout(result, 'onpage', {
        identity: currentSessionVersion,
      });
      if (!opened) return;
      // El proveedor cerró el checkout: aquí no se confirma nada. La API
      // confirma la inscripción cuando el webhook firmado registra el pago.
      await refresh();
      toast.info({
        title: 'Pago en verificación',
        message:
          'El proveedor cerró el checkout. La API confirmará tu plaza cuando registre el pago.',
      });
    },
    onError: (failure) => setError(failure),
  });

  const myTeamId = useMemo(
    () => myRegistration?.teamId ?? competition.data?.myTeamId ?? null,
    [myRegistration, competition.data],
  );

  if (competition.isPending) return <p className="dash-empty">Cargando la competencia…</p>;
  if (competition.isError || !competition.data) {
    return (
      <section className="dash-page">
        <h2>Competencia no disponible</h2>
        <p>{apiMessage(competition.error)}</p>
        <Link className="button button-ghost" to="/eventos">
          Volver a la vitrina
        </Link>
      </section>
    );
  }

  const detail = competition.data;
  // El detalle del jugador puede omitir el estado de su inscripción: la
  // inscripción personal (`mine`) es la que decide si toca pagar y si ya no se
  // puede volver a inscribir. Nunca se reinscribe a quien ya tiene plaza.
  const myStatus = myRegistration?.status ?? detail.myRegistrationStatus ?? null;

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <p className="content-field-hint">
            <Link to="/eventos">Eventos</Link> / {detail.sport.name}
          </p>
          <h2>{detail.name}</h2>
          <p>
            {MODALITY_LABEL[detail.modality]} ·{' '}
            {formatEventFee(detail.registrationFeeMinor, detail.currency)} {detail.currency} ·{' '}
            {open ? 'Inscripción abierta' : 'Inscripción cerrada'}
          </p>
        </div>
      </header>

      {error ? <Alert error={error} /> : null}

      {mine.isError ? (
        <div className="dash-card" role="alert">
          <p className="content-field-hint">
            No pudimos revisar tu inscripción: sin ese dato no se ofrecen acciones
            que podrían duplicarla.
          </p>
          <p>{apiMessage(mine.error)}</p>
          <div className="content-actions">
            <button
              type="button"
              className="button button-primary button-compact"
              disabled={mine.isFetching}
              onClick={() => mine.refetch()}
            >
              {mine.isFetching ? 'Reintentando…' : 'Reintentar'}
            </button>
          </div>
        </div>
      ) : null}

      <div className="dash-card evento-summary">
        <div className="evento-summary-grid">
          <div>
            <span className="content-field-hint">Fechas</span>
            <strong>
              {formatEventMoment(detail.startsAt)} → {formatEventMoment(detail.endsAt)}
            </strong>
          </div>
          <div>
            <span className="content-field-hint">Cierre de inscripción</span>
            <strong>{formatEventMoment(detail.registrationClosesAt)}</strong>
          </div>
          <div>
            <span className="content-field-hint">Sedes</span>
            <strong>
              {(detail.venues ?? []).map((venue) => venue.name).join(', ') || 'Sede'}
            </strong>
          </div>
          <div>
            <span className="content-field-hint">Premio</span>
            <strong>{detail.prize || 'Por definir'}</strong>
          </div>
          <div>
            <span className="content-field-hint">Fases</span>
            <strong>{detail.phases.join(' · ') || '—'}</strong>
          </div>
          <div>
            <span className="content-field-hint">Mi inscripción</span>
            <strong>
              {mine.isError
                ? 'No disponible'
                : myStatus
                  ? REGISTRATION_LABEL[myStatus]
                  : 'Sin inscripción'}
            </strong>
          </div>
        </div>
        {detail.rules ? <p className="evento-rules">{detail.rules}</p> : null}
      </div>

      {myStatus === 'pending_payment' ? (
        <div className="dash-card">
          <h3 className="content-card-title">Pago pendiente</h3>
          <p className="content-field-hint">
            Puedes pagar con tarjeta (DaviPay) o en la sede en efectivo o
            transferencia. La API confirma la inscripción solo cuando registra el pago.
          </p>
          <div className="content-actions">
            <button
              type="button"
              className="button button-primary button-compact"
              disabled={card.isPending || !myRegistration}
              onClick={() => {
                setError(null);
                if (myRegistration) card.mutate(myRegistration.id);
              }}
            >
              {card.isPending ? 'Abriendo pasarela…' : 'Pagar con tarjeta'}
            </button>
          </div>
        </div>
      ) : null}

      {detail.modality === 'individual' ? (
        <div className="dash-card">
          <h3 className="content-card-title">Inscripción individual</h3>
          <p className="content-field-hint">
            La inscripción se crea a tu nombre. Con costo mayor que cero nace pendiente
            de pago.
          </p>
          <button
            type="button"
            className="button button-primary button-compact"
            disabled={
              !open || mine.isError || Boolean(myStatus) || register.isPending
            }
            onClick={() => register.mutate()}
          >
            {myStatus
              ? 'Ya estás inscrito'
              : register.isPending
                ? 'Inscribiendo…'
                : 'Inscribirme'}
          </button>
        </div>
      ) : (
        <div className="dash-card">
          <h3 className="content-card-title">Equipos</h3>
          {myStatus ? (
            <p className="content-field-hint">
              Ya tienes una inscripción
              {myTeamId ? ' con tu equipo' : ''}. La API no permite duplicarla en la
              misma competencia.
            </p>
          ) : (
            <form
              className="evento-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                setFormError(null);
                if (teamName.trim().length < 2) {
                  setFormError('El nombre del equipo necesita al menos 2 caracteres.');
                  return;
                }
                newTeam.mutate();
              }}
            >
              <div className="content-field-row">
                <label className="content-field">
                  <span>Nombre del equipo</span>
                  <input
                    maxLength={80}
                    value={teamName}
                    onChange={(event) => setTeamName(event.target.value)}
                  />
                </label>
                <label className="content-field">
                  <span>Ingreso</span>
                  <select
                    value={teamVisibility}
                    onChange={(event) =>
                      setTeamVisibility(event.target.value as 'public' | 'private')
                    }
                  >
                    <option value="public">Público (ingreso directo)</option>
                    <option value="private">Privado (solicitud al líder)</option>
                  </select>
                </label>
              </div>
              {formError ? (
                <p className="field-error" role="alert">
                  {formError}
                </p>
              ) : null}
              <button
                type="submit"
                className="button button-primary button-compact"
                disabled={!open || mine.isError || newTeam.isPending}
              >
                {newTeam.isPending ? 'Creando…' : 'Crear equipo y liderar'}
              </button>
            </form>
          )}

          {teams.isPending ? (
            <p className="content-empty">Cargando equipos…</p>
          ) : (teams.data ?? []).length === 0 ? (
            <p className="content-empty">Todavía no hay equipos inscritos.</p>
          ) : (
            <ul className="evento-team-list">
              {(teams.data ?? []).map((team: Team) => (
                <li key={team.id}>
                  <div>
                    <strong>{team.name}</strong>
                    <span className="content-field-hint">
                      {team.memberCount} integrantes ·{' '}
                      {team.visibility === 'public' ? 'Público' : 'Privado'}
                    </span>
                  </div>
                  <div className="inline-actions">
                    <button
                      type="button"
                      className="button button-ghost button-compact"
                      disabled={
                        !open ||
                        mine.isError ||
                        join.isPending ||
                        Boolean(myStatus)
                      }
                      onClick={() => join.mutate(team.id)}
                    >
                      {team.visibility === 'public' ? 'Unirme' : 'Solicitar ingreso'}
                    </button>
                    <button
                      type="button"
                      className="button button-ghost button-compact"
                      onClick={() =>
                        setOpenRequestsFor((current) =>
                          current === team.id ? null : team.id,
                        )
                      }
                    >
                      Solicitudes
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {openRequestsFor ? (
            <div className="evento-requests">
              <h4>Solicitudes pendientes</h4>
              {requests.isPending ? (
                <p className="content-empty">Cargando solicitudes…</p>
              ) : requests.isError ? (
                <p className="content-empty">
                  Solo el líder del equipo puede ver las solicitudes.
                </p>
              ) : (requests.data ?? []).length === 0 ? (
                <p className="content-empty">No hay solicitudes pendientes.</p>
              ) : (
                <ul className="evento-team-list">
                  {(requests.data ?? []).map((request) => (
                    <li key={request.id}>
                      <span>{request.userId}</span>
                      <div className="inline-actions">
                        <button
                          type="button"
                          className="button button-ghost button-compact"
                          onClick={() =>
                            resolve.mutate({ requestId: request.id, status: 'approved' })
                          }
                        >
                          Aprobar
                        </button>
                        <button
                          type="button"
                          className="button button-ghost button-compact"
                          onClick={() =>
                            resolve.mutate({ requestId: request.id, status: 'rejected' })
                          }
                        >
                          Rechazar
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
