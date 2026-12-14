import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../../api/client';
import {
  apiMessage,
  establishmentKeys,
  fetchEstablishment,
  fetchSpaces,
} from '../../../api/establishments';
import {
  createScheduleBlock,
  deleteScheduleBlock,
  eventosKeys,
  fetchCalendar,
  fetchMatches,
  scheduleConflict,
  updateScheduleBlock,
  type Competition,
  type ScheduleBlock,
  type ScheduleConflict,
} from '../../../api/eventos';
import { Alert } from '../../Alert';
import { useToast } from '../../ToastProvider';
import {
  blockRange,
  buildBlockInput,
  conflictMessage,
  formatBlockRange,
  isoToLocalInput,
  type BlockFormErrors,
} from '../../../eventos/model';

interface VenueOption {
  id: string;
  name: string;
}

function competitionVenues(competition: Competition): VenueOption[] {
  const venues = (competition.venues ?? []).map((venue) => ({
    id: venue.establishmentId,
    name: venue.name,
  }));
  if (venues.length === 0) {
    return [{ id: competition.establishmentId, name: 'Sede principal' }];
  }
  return venues;
}

/**
 * Calendario de bloques de la competencia.
 *
 * Un bloque es una cancha ocupada de verdad: la API crea una reserva con la
 * restricción de no solapamiento. Si la franja choca, el 409 trae el detalle y
 * el formulario se conserva tal cual para corregir la hora o la cancha.
 */
export function EventoCalendario({
  establishmentId,
  competition,
  canManage,
}: {
  establishmentId: string;
  competition: Competition;
  canManage: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const venues = useMemo(() => competitionVenues(competition), [competition]);
  const [venueId, setVenueId] = useState(venues[0]?.id ?? '');
  const [spaceId, setSpaceId] = useState('');
  const [matchId, setMatchId] = useState('');
  const [date, setDate] = useState('');
  const [startsAt, setStartsAt] = useState('10:00');
  const [endsAt, setEndsAt] = useState('11:30');
  const [errors, setErrors] = useState<BlockFormErrors>({});
  const [conflict, setConflict] = useState<ScheduleConflict | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [editing, setEditing] = useState<ScheduleBlock | null>(null);

  useEffect(() => {
    setVenueId(venues[0]?.id ?? '');
  }, [venues]);

  const spaces = useQueries({
    queries: venues.map((venue) => ({
      queryKey: establishmentKeys.spaces(venue.id),
      queryFn: () => fetchSpaces(venue.id),
      retry: shouldRetry,
    })),
  });
  const venueSpaces =
    spaces[venues.findIndex((venue) => venue.id === venueId)]?.data ?? [];

  /**
   * La zona horaria de cada sede: la fecha y las horas del bloque se escriben y
   * se muestran en el reloj de la sede, no en el del navegador del operador.
   */
  const venueDetails = useQueries({
    queries: venues.map((venue) => ({
      queryKey: establishmentKeys.detail(venue.id),
      queryFn: () => fetchEstablishment(venue.id),
      retry: shouldRetry,
    })),
  });
  const venueTimeZone =
    venueDetails[venues.findIndex((venue) => venue.id === venueId)]?.data?.timezone ?? null;

  useEffect(() => {
    setSpaceId('');
  }, [venueId]);

  const calendar = useQuery({
    queryKey: eventosKeys.calendar(establishmentId, competition.id),
    queryFn: () => fetchCalendar(establishmentId, competition.id, {}),
    retry: (failureCount, failure) => {
      // 404: la rama de la API con bloques aún no está desplegada.
      if (failure && typeof failure === 'object' && 'status' in failure) {
        if ((failure as { status?: number }).status === 404) return false;
      }
      return shouldRetry(failureCount, failure);
    },
  });

  const matches = useQuery({
    queryKey: eventosKeys.matches(establishmentId, competition.id),
    queryFn: () => fetchMatches(establishmentId, competition.id, { status: 'scheduled' }),
    retry: shouldRetry,
  });

  const scheduledMatchIds = useMemo(
    () => new Set((calendar.data ?? []).map((block) => block.match.id)),
    [calendar.data],
  );
  const availableMatches = useMemo(
    () => (matches.data ?? []).filter((match) => !scheduledMatchIds.has(match.id)),
    [matches.data, scheduledMatchIds],
  );

  const create = useMutation({
    mutationFn: () => {
      const built = buildBlockInput({
        matchId,
        establishmentId: venueId,
        spaceId,
        date,
        startsAt,
        endsAt,
        timeZone: venueTimeZone,
      });
      if (!built.input) throw new Error('block-invalid');
      if (editing) {
        // Reprogramar mueve la reserva y el bloque juntos; el partido no cambia.
        return updateScheduleBlock(establishmentId, competition.id, editing.id, {
          spaceId: built.input.spaceId,
          startsAt: built.input.startsAt,
          endsAt: built.input.endsAt,
        });
      }
      return createScheduleBlock(establishmentId, competition.id, matchId, built.input);
    },
    onSuccess: async () => {
      setConflict(null);
      setError(null);
      setMatchId('');
      setEditing(null);
      await queryClient.invalidateQueries({
        queryKey: eventosKeys.calendar(establishmentId, competition.id),
      });
      await queryClient.invalidateQueries({
        queryKey: eventosKeys.matches(establishmentId, competition.id),
      });
      await queryClient.invalidateQueries({
        queryKey: eventosKeys.competition(establishmentId, competition.id),
      });
      toast.success({
        title: editing ? 'Bloque reprogramado' : 'Bloque reservado',
        message: 'La cancha quedó ocupada en el calendario.',
      });
    },
    onError: (failure) => {
      const detail = scheduleConflict(failure);
      if (detail) {
        // Los datos del formulario se quedan como están: solo se explica el choque.
        setConflict(detail);
        setError(null);
        return;
      }
      setConflict(null);
      setError(failure);
    },
  });

  const remove = useMutation({
    mutationFn: (blockId: string) =>
      deleteScheduleBlock(establishmentId, competition.id, blockId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: eventosKeys.calendar(establishmentId, competition.id),
      });
      toast.success({ title: 'Bloque liberado', message: 'La cancha volvió a estar libre.' });
    },
    onError: (failure) => setError(failure),
  });

  function startEdit(block: ScheduleBlock) {
    // El formulario trabaja en el reloj de la sede del bloque, aunque el
    // operador esté en otra zona.
    const blockTimeZone =
      venueDetails[venues.findIndex((venue) => venue.id === block.establishment.id)]?.data
        ?.timezone ?? venueTimeZone;
    const start = isoToLocalInput(block.startsAt, blockTimeZone);
    const end = isoToLocalInput(block.endsAt, blockTimeZone);
    setEditing(block);
    setConflict(null);
    setError(null);
    setErrors({});
    setMatchId(block.match.id);
    setVenueId(block.establishment.id);
    setSpaceId(block.space.id);
    setDate(start.slice(0, 10));
    setStartsAt(start.slice(11, 16));
    setEndsAt(end.slice(11, 16));
  }

  function cancelEdit() {
    setEditing(null);
    setConflict(null);
    setMatchId('');
    setSpaceId('');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setConflict(null);
    if (!venueTimeZone) {
      // Sin la zona de la sede la franja se reservaría en la hora del
      // navegador: no se guarda hasta que la API diga cuál es su reloj.
      setErrors({ range: 'Falta la zona horaria de la sede: espera a que cargue para reservar.' });
      return;
    }
    const built = buildBlockInput({
      matchId,
      establishmentId: venueId,
      spaceId,
      date,
      startsAt,
      endsAt,
      timeZone: venueTimeZone,
    });
    setErrors(built.errors);
    if (!built.input) return;
    create.mutate();
  }

  const rangeValid = Boolean(venueTimeZone) && Boolean(blockRange(date, startsAt, endsAt, venueTimeZone));

  return (
    <div>
      {canManage ? (
        <form className="dash-card evento-inline-form" onSubmit={submit} noValidate>
          <h3 className="content-card-title">
            {editing ? 'Reprogramar bloque' : 'Nuevo bloque'}
          </h3>
          <p className="content-field-hint">
            Sede, cancha, fecha y rango del partido. Si la franja se solapa, tus datos
            se conservan para corregir.
          </p>
          <div className="content-field-row">
            <label className="content-field">
              <span>Partido</span>
              <select
                value={matchId}
                disabled={Boolean(editing)}
                onChange={(event) => setMatchId(event.target.value)}
              >
                <option value="">Elige partido</option>
                {editing ? (
                  <option value={editing.match.id}>
                    {editing.match.homeName} vs {editing.match.awayName}
                  </option>
                ) : null}
                {availableMatches.map((match) => (
                  <option key={match.id} value={match.id}>
                    {match.id.slice(0, 8)} · {match.scheduledAt ? 'programado' : 'sin fecha'}
                  </option>
                ))}
              </select>
              {errors.matchId ? <span className="field-error">{errors.matchId}</span> : null}
            </label>
            <label className="content-field">
              <span>Sede</span>
              <select
                value={venueId}
                disabled={Boolean(editing)}
                onChange={(event) => setVenueId(event.target.value)}
              >
                {venues.map((venue) => (
                  <option key={venue.id} value={venue.id}>
                    {venue.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="content-field">
              <span>Cancha</span>
              <select value={spaceId} onChange={(event) => setSpaceId(event.target.value)}>
                <option value="">Elige cancha</option>
                {venueSpaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
              {errors.spaceId ? <span className="field-error">{errors.spaceId}</span> : null}
            </label>
          </div>
          <div className="content-field-row">
            <label className="content-field">
              <span>Fecha</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
              {errors.date ? <span className="field-error">{errors.date}</span> : null}
            </label>
            <label className="content-field">
              <span>Inicio</span>
              <input
                type="time"
                value={startsAt}
                onChange={(event) => setStartsAt(event.target.value)}
              />
            </label>
            <label className="content-field">
              <span>Fin</span>
              <input
                type="time"
                value={endsAt}
                onChange={(event) => setEndsAt(event.target.value)}
              />
            </label>
          </div>
          {errors.range ? (
            <p className="field-error" role="alert">
              {errors.range}
            </p>
          ) : null}
          {venueTimeZone ? null : (
            <p className="content-field-hint" role="status">
              La fecha y las horas se reservan en el reloj de la sede: se habilitan
              cuando cargue su zona horaria.
            </p>
          )}
          {conflict ? (
            <div className="alert" role="alert">
              <p>{conflictMessage(conflict, venueTimeZone)}</p>
              <p className="content-field-hint">
                Cambia la hora, la fecha o la cancha; lo que ya escribiste sigue aquí.
              </p>
            </div>
          ) : null}
          {error ? <Alert error={error} /> : null}
          <div className="content-actions">
            {editing ? (
              <button
                type="button"
                className="button button-ghost button-compact"
                onClick={cancelEdit}
              >
                Cancelar edición
              </button>
            ) : null}
            <button
              type="submit"
              className="button button-primary button-compact"
              disabled={create.isPending || !rangeValid}
            >
              {create.isPending
                ? 'Reservando…'
                : editing
                  ? 'Guardar bloque'
                  : 'Reservar bloque'}
            </button>
          </div>
        </form>
      ) : null}

      {calendar.isPending ? (
        <p className="content-empty">Cargando el calendario…</p>
      ) : calendar.isError ? (
        <p className="content-empty">
          No pudimos cargar el calendario de bloques: {apiMessage(calendar.error)}
        </p>
      ) : (calendar.data ?? []).length === 0 ? (
        <p className="content-empty">No hay bloques reservados para esta competencia.</p>
      ) : (
        <div className="content-table-wrap">
          <table className="content-table" aria-label="Bloques del calendario">
            <thead>
              <tr>
                <th scope="col">Franja</th>
                <th scope="col">Sede</th>
                <th scope="col">Cancha</th>
                <th scope="col">Partido</th>
                <th scope="col">Duración</th>
                {canManage ? (
                  <th scope="col">
                    <span className="content-visually-hidden">Acciones</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {(calendar.data ?? []).map((block) => (
                <tr key={block.id}>
                  <td>
                    <strong>{formatBlockRange(block.startsAt, block.endsAt, venueTimeZone)}</strong>
                  </td>
                  <td>{block.establishment.name}</td>
                  <td>{block.space.name}</td>
                  <td>
                    {block.match.homeName} vs {block.match.awayName}
                  </td>
                  <td>{block.durationMinutes} min</td>
                  {canManage ? (
                    <td>
                      <div className="inline-actions">
                        <button
                          type="button"
                          className="button button-ghost button-compact"
                          onClick={() => startEdit(block)}
                        >
                          Reprogramar
                        </button>
                        <button
                          type="button"
                          className="button button-ghost button-compact"
                          onClick={() => remove.mutate(block.id)}
                          disabled={remove.isPending}
                        >
                          Liberar
                        </button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
