import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../../api/client';
import {
  apiMessage,
  establishmentKeys,
  fetchEstablishment,
} from '../../../api/establishments';
import {
  createMatch,
  eventosKeys,
  fetchMatches,
  fetchRegistrations,
  registerMatchResult,
  type Match,
  type RegistrationWithCompetitor,
  type Sport,
} from '../../../api/eventos';
import { Alert } from '../../Alert';
import { useToast } from '../../ToastProvider';
import {
  MATCH_LABEL,
  formatEventMoment,
  localInputToIso,
  sportPreset,
} from '../../../eventos/model';

function competitorName(
  registrationId: string,
  registrations: RegistrationWithCompetitor[],
): string {
  const registration = registrations.find((item) => item.id === registrationId);
  return registration?.teamName ?? registration?.playerName ?? 'Inscripción';
}

/**
 * Partidos de la competencia: programación y resultado.
 *
 * Solo se ofrecen inscripciones confirmadas, como exige la API. El marcador
 * cambia con el deporte: goles y tarjetas en fútbol; sets y games en pádel y
 * tenis. Repetir el resultado lo corrige sin borrar el partido.
 */
export function EventoPartidos({
  establishmentId,
  competitionId,
  sport,
  canManage,
  onChanged,
}: {
  establishmentId: string;
  competitionId: string;
  sport: Sport;
  canManage: boolean;
  onChanged?: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const preset = sportPreset(sport.code);
  const [error, setError] = useState<unknown>(null);
  const [homeId, setHomeId] = useState('');
  const [awayId, setAwayId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [resultFor, setResultFor] = useState<Match | null>(null);

  /**
   * Reloj de la sede: la fecha del partido se escribe y se muestra en su zona,
   * no en la del navegador del operador.
   */
  const venue = useQuery({
    queryKey: establishmentKeys.detail(establishmentId),
    queryFn: () => fetchEstablishment(establishmentId),
    retry: shouldRetry,
  });
  const venueTimeZone = venue.data?.timezone ?? null;

  /**
   * El formulario y el diálogo pertenecen a UNA competencia: al cambiar de
   * competencia no puede quedar elegida una inscripción de la anterior ni un
   * resultado abierto que se guardaría en la otra.
   */
  useEffect(() => {
    setHomeId('');
    setAwayId('');
    setScheduledAt('');
    setFormError(null);
    setError(null);
    setResultFor(null);
  }, [competitionId]);

  const matches = useQuery({
    queryKey: eventosKeys.matches(establishmentId, competitionId),
    queryFn: () => fetchMatches(establishmentId, competitionId),
    retry: shouldRetry,
  });

  const registrations = useQuery({
    queryKey: eventosKeys.registrations(establishmentId, competitionId),
    queryFn: () => fetchRegistrations(establishmentId, competitionId, { limit: 100 }),
    retry: shouldRetry,
  });

  const confirmed = useMemo(
    () => (registrations.data ?? []).filter((item) => item.status === 'confirmed'),
    [registrations.data],
  );

  const refresh = async () => {
    await queryClient.invalidateQueries({
      queryKey: eventosKeys.matches(establishmentId, competitionId),
    });
    await queryClient.invalidateQueries({
      queryKey: eventosKeys.standings(establishmentId, competitionId),
    });
    await queryClient.invalidateQueries({
      queryKey: eventosKeys.competition(establishmentId, competitionId),
    });
    onChanged?.();
  };

  const create = useMutation({
    mutationFn: () => {
      const scheduled = scheduledAt ? localInputToIso(scheduledAt, venueTimeZone) : undefined;
      return createMatch(establishmentId, competitionId, {
        homeRegistrationId: homeId,
        awayRegistrationId: awayId,
        ...(scheduled ? { scheduledAt: scheduled } : {}),
      });
    },
    onSuccess: async () => {
      await refresh();
      setHomeId('');
      setAwayId('');
      setScheduledAt('');
      toast.success({ title: 'Partido programado', message: 'Ya aparece en el listado.' });
    },
    onError: (failure) => setError(failure),
  });

  function submitCreate(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setFormError(null);
    if (!homeId || !awayId) {
      setFormError('Elige las dos inscripciones del partido.');
      return;
    }
    if (homeId === awayId) {
      setFormError('Un equipo no puede jugar contra sí mismo.');
      return;
    }
    if (scheduledAt && !venueTimeZone) {
      setFormError(
        'Falta la zona horaria de la sede: espera a que cargue para programar la fecha.',
      );
      return;
    }
    create.mutate();
  }

  if (matches.isPending) return <p className="content-empty">Cargando partidos…</p>;
  if (matches.isError) return <Alert error={matches.error} />;

  const rows = matches.data ?? [];

  return (
    <div>
      {error ? <Alert error={error} /> : null}

      {canManage ? (
        <form className="dash-card evento-inline-form" onSubmit={submitCreate} noValidate>
          <h3 className="content-card-title">Programar partido</h3>
          <div className="content-field-row">
            <label className="content-field">
              <span>Local</span>
              <select value={homeId} onChange={(event) => setHomeId(event.target.value)}>
                <option value="">Elige inscripción</option>
                {confirmed.map((registration) => (
                  <option key={registration.id} value={registration.id}>
                    {registration.teamName ?? registration.playerName ?? registration.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="content-field">
              <span>Visitante</span>
              <select value={awayId} onChange={(event) => setAwayId(event.target.value)}>
                <option value="">Elige inscripción</option>
                {confirmed.map((registration) => (
                  <option key={registration.id} value={registration.id}>
                    {registration.teamName ?? registration.playerName ?? registration.id}
                  </option>
                ))}
              </select>
            </label>
            <label className="content-field">
              <span>Fecha (opcional)</span>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(event) => setScheduledAt(event.target.value)}
              />
            </label>
          </div>
          {formError ? (
            <p className="field-error" role="alert">
              {formError}
            </p>
          ) : null}
          {confirmed.length < 2 ? (
            <p className="content-field-hint">
              Hacen falta al menos dos inscripciones confirmadas para programar un
              partido.
            </p>
          ) : null}
          {scheduledAt && !venueTimeZone ? (
            <p className="content-field-hint" role="status">
              La fecha se programa en el reloj de la sede: se habilita cuando cargue su
              zona horaria.
            </p>
          ) : null}
          <div className="content-actions">
            <button
              type="submit"
              className="button button-primary button-compact"
              disabled={
                create.isPending ||
                confirmed.length < 2 ||
                Boolean(scheduledAt && !venueTimeZone)
              }
            >
              {create.isPending ? 'Programando…' : 'Programar partido'}
            </button>
          </div>
        </form>
      ) : null}

      {rows.length === 0 ? (
        <p className="content-empty">Todavía no hay partidos programados.</p>
      ) : (
        <div className="content-table-wrap">
          <table className="content-table" aria-label="Partidos">
            <thead>
              <tr>
                <th scope="col">Partido</th>
                <th scope="col">Programado</th>
                <th scope="col">Estado</th>
                <th scope="col">Marcador</th>
                {canManage ? (
                  <th scope="col">
                    <span className="content-visually-hidden">Acciones</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((match) => (
                <tr key={match.id}>
                  <td>
                    <strong>
                      {competitorName(match.homeRegistrationId, registrations.data ?? [])} vs{' '}
                      {competitorName(match.awayRegistrationId, registrations.data ?? [])}
                    </strong>
                  </td>
                  <td>{formatEventMoment(match.scheduledAt, venueTimeZone)}</td>
                  <td>{MATCH_LABEL[match.status]}</td>
                  <td>
                    {match.result
                      ? `${match.result.homeScore}–${match.result.awayScore}${
                          preset.score === 'sets' &&
                          match.result.homeGames !== null &&
                          match.result.awayGames !== null
                            ? ` (${match.result.homeGames}–${match.result.awayGames} games)`
                            : ''
                        }`
                      : 'Sin resultado'}
                  </td>
                  {canManage ? (
                    <td>
                      <button
                        type="button"
                        className="button button-ghost button-compact"
                        onClick={() => {
                          setError(null);
                          setResultFor(match);
                        }}
                        disabled={match.status === 'cancelled'}
                      >
                        {match.result ? 'Corregir resultado' : 'Registrar resultado'}
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {resultFor && resultFor.competitionId === competitionId ? (
        <ResultadoDialog
          establishmentId={establishmentId}
          match={resultFor}
          score={preset.score}
          homeName={competitorName(resultFor.homeRegistrationId, registrations.data ?? [])}
          awayName={competitorName(resultFor.awayRegistrationId, registrations.data ?? [])}
          onClose={() => setResultFor(null)}
          onSaved={async () => {
            setResultFor(null);
            await refresh();
            toast.success({
              title: 'Resultado guardado',
              message: 'La tabla de posiciones se recalculó.',
            });
          }}
          onError={setError}
        />
      ) : null}
    </div>
  );
}

function ResultadoDialog({
  establishmentId,
  match,
  score,
  homeName,
  awayName,
  onClose,
  onSaved,
  onError,
}: {
  establishmentId: string;
  match: Match;
  score: 'goals' | 'sets';
  homeName: string;
  awayName: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (error: unknown) => void;
}) {
  const [home, setHome] = useState(String(match.result?.homeScore ?? 0));
  const [away, setAway] = useState(String(match.result?.awayScore ?? 0));
  const [homeGames, setHomeGames] = useState(
    match.result?.homeGames !== null && match.result?.homeGames !== undefined
      ? String(match.result.homeGames)
      : '',
  );
  const [awayGames, setAwayGames] = useState(
    match.result?.awayGames !== null && match.result?.awayGames !== undefined
      ? String(match.result.awayGames)
      : '',
  );
  const [homeYellow, setHomeYellow] = useState(String(match.result?.homeYellowCards ?? 0));
  const [homeRed, setHomeRed] = useState(String(match.result?.homeRedCards ?? 0));
  const [awayYellow, setAwayYellow] = useState(String(match.result?.awayYellowCards ?? 0));
  const [awayRed, setAwayRed] = useState(String(match.result?.awayRedCards ?? 0));
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () => {
      const homeScore = Number(home);
      const awayScore = Number(away);
      if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore)) {
        throw new Error('Los marcadores deben ser enteros.');
      }
      return registerMatchResult(establishmentId, match.competitionId, match.id, {
        homeScore,
        awayScore,
        ...(score === 'sets'
          ? {
              homeGames: homeGames === '' ? 0 : Number(homeGames),
              awayGames: awayGames === '' ? 0 : Number(awayGames),
            }
          : {
              homeYellowCards: Number(homeYellow),
              homeRedCards: Number(homeRed),
              awayYellowCards: Number(awayYellow),
              awayRedCards: Number(awayRed),
            }),
      });
    },
    onSuccess: () => void onSaved(),
    onError: (failure) => {
      setError(apiMessage(failure));
      onError(failure);
    },
  });

  return (
    <div className="dash-modal" role="presentation" onClick={onClose}>
      <div
        className="dash-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resultado-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="resultado-title">Registrar resultado</h2>
        <p className="content-field-hint">
          {homeName} vs {awayName}. Repetir la llamada corrige el resultado.
        </p>
        {error ? <Alert error={error} /> : null}
        <div className="content-field-row">
          <label className="content-field">
            <span>{homeName}</span>
            <input inputMode="numeric" value={home} onChange={(event) => setHome(event.target.value)} />
          </label>
          <label className="content-field">
            <span>{awayName}</span>
            <input inputMode="numeric" value={away} onChange={(event) => setAway(event.target.value)} />
          </label>
        </div>
        {score === 'sets' ? (
          <div className="content-field-row">
            <label className="content-field">
              <span>Games local</span>
              <input
                inputMode="numeric"
                value={homeGames}
                onChange={(event) => setHomeGames(event.target.value)}
              />
            </label>
            <label className="content-field">
              <span>Games visitante</span>
              <input
                inputMode="numeric"
                value={awayGames}
                onChange={(event) => setAwayGames(event.target.value)}
              />
            </label>
          </div>
        ) : (
          <div className="content-field-row">
            <label className="content-field">
              <span>Amarillas local</span>
              <input
                inputMode="numeric"
                value={homeYellow}
                onChange={(event) => setHomeYellow(event.target.value)}
              />
            </label>
            <label className="content-field">
              <span>Rojas local</span>
              <input inputMode="numeric" value={homeRed} onChange={(event) => setHomeRed(event.target.value)} />
            </label>
            <label className="content-field">
              <span>Amarillas visitante</span>
              <input
                inputMode="numeric"
                value={awayYellow}
                onChange={(event) => setAwayYellow(event.target.value)}
              />
            </label>
            <label className="content-field">
              <span>Rojas visitante</span>
              <input
                inputMode="numeric"
                value={awayRed}
                onChange={(event) => setAwayRed(event.target.value)}
              />
            </label>
          </div>
        )}
        <div className="content-actions">
          <button type="button" className="button button-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={save.isPending}
            onClick={() => save.mutate()}
          >
            {save.isPending ? 'Guardando…' : 'Guardar resultado'}
          </button>
        </div>
      </div>
    </div>
  );
}
