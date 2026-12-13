import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../../api/client';
import {
  apiMessage,
  establishmentKeys,
  fetchEstablishment,
} from '../../../api/establishments';
import {
  createCompetition,
  eventosKeys,
  updateCompetition,
  type Competition,
  type Sport,
} from '../../../api/eventos';
import { Alert } from '../../Alert';
import { useToast } from '../../ToastProvider';
import { useAuthorizedEventVenues } from '../../../dashboard/useEventos';
import { ContentDialog } from '../content/ContentDialog';
import { ContentField } from '../content/ContentUi';
import {
  applyEventType,
  applySport,
  buildCompetitionInput,
  competitionFormDefaults,
  competitionToForm,
  isoToLocalInput,
  sportPreset,
  type CompetitionFormErrors,
  type CompetitionFormValues,
} from '../../../eventos/model';

const STATUS_OPTIONS = [
  { value: 'draft', label: 'Borrador (no acepta inscripciones)' },
  { value: 'published', label: 'Publicada (inscripción abierta)' },
  { value: 'in_progress', label: 'En juego' },
  { value: 'finished', label: 'Terminada' },
] as const;

/** Fechas del formulario, cada una con su propio estado de edición. */
type DateField = 'registrationClosesAt' | 'startsAt' | 'endsAt';

const DATE_FIELDS: readonly DateField[] = ['registrationClosesAt', 'startsAt', 'endsAt'];

function untouchedDates(): Record<DateField, boolean> {
  return { registrationClosesAt: false, startsAt: false, endsAt: false };
}

export interface EventoVenueOption {
  id: string;
  name: string;
}

/**
 * Alta y edición de una competencia.
 *
 * El formulario cambia con el deporte (duración, desempates y marcador) y con
 * el tipo: un torneo usa fases; un partido único declara una sola fase. Nunca
 * decide permisos ni cobros: la API valida `eventos:create`/`eventos:manage`,
 * la capacidad `eventos.gestionar` y el costo.
 */
export function EventoFormDialog({
  open,
  establishmentId,
  currency,
  sports,
  venues,
  competition,
  onClose,
}: {
  open: boolean;
  establishmentId: string;
  currency: string;
  sports: Sport[];
  venues: EventoVenueOption[];
  competition?: Competition | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const primaryVenue = venues.find((venue) => venue.id === establishmentId);
  const otherVenueIds = useMemo(
    () => venues.filter((venue) => venue.id !== establishmentId).map((venue) => venue.id),
    [venues, establishmentId],
  );
  const permissions = useAuthorizedEventVenues(otherVenueIds);
  /**
   * Zona horaria de la sede que organiza: las fechas del formulario se leen y
   * se guardan en su reloj, no en el del navegador del operador.
   */
  const venueDetails = useQueries({
    queries: venues.map((venue) => ({
      queryKey: establishmentKeys.detail(venue.id),
      queryFn: () => fetchEstablishment(venue.id),
      retry: shouldRetry,
    })),
  });
  const venueIndex = venues.findIndex((venue) => venue.id === establishmentId);
  const venueTimeZone = venueDetails[venueIndex]?.data?.timezone ?? null;
  const [values, setValues] = useState<CompetitionFormValues>(() =>
    competitionFormDefaults({ sports, sportId: competition?.sport.id, currency }),
  );
  const [extraVenues, setExtraVenues] = useState<string[]>([]);
  const [errors, setErrors] = useState<CompetitionFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  /**
   * Qué fecha escribió la persona: su valor manda sobre la precarga, y solo
   * las que siguen intactas se re-expresan cuando llega la zona de la sede.
   */
  const editedDates = useRef<Record<DateField, boolean>>(untouchedDates());

  useEffect(() => {
    if (!open) return;
    editedDates.current = untouchedDates();
    setErrors({});
    setServerError(null);
    if (competition) {
      setValues(competitionToForm(competition, currency, venueTimeZone));
      setExtraVenues(
        (competition.venues ?? [])
          .filter((venue) => venue.establishmentId !== establishmentId)
          .map((venue) => venue.establishmentId),
      );
      return;
    }
    setValues(competitionFormDefaults({ sports, currency }));
    setExtraVenues([]);
    // La zona de la sede se agrega aparte (abajo): no debe volver a precargar
    // el formulario ni borrar lo que la persona ya escribió.
  }, [open, competition, currency, sports, establishmentId]);

  /**
   * La zona de la sede puede resolverse después de abrir el diálogo. Cuando
   * llega, las fechas precargadas se re-expresan en su reloj conservando el
   * instante que tenían; la que la persona ya editó se deja como la escribió.
   */
  useEffect(() => {
    if (!open || !competition || !venueTimeZone) return;
    setValues((current) => {
      const next = { ...current };
      let changed = false;
      for (const field of DATE_FIELDS) {
        if (editedDates.current[field]) continue;
        const value = isoToLocalInput(competition[field], venueTimeZone);
        if (next[field] === value) continue;
        next[field] = value;
        changed = true;
      }
      return changed ? next : current;
    });
  }, [open, competition, venueTimeZone]);

  const preset = sportPreset(values.sportCode);

  const mutation = useMutation({
    mutationFn: (input: ReturnType<typeof buildCompetitionInput>['input']) => {
      if (!input) throw new Error('Formulario incompleto');
      return competition
        ? updateCompetition(establishmentId, competition.id, input)
        : createCompetition(establishmentId, input);
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({
        queryKey: eventosKeys.competitions(establishmentId),
      });
      await queryClient.invalidateQueries({
        queryKey: eventosKeys.competition(establishmentId, saved.id),
      });
      toast.success({
        title: competition ? 'Competencia actualizada' : 'Competencia creada',
        message: `${saved.name} quedó ${saved.status === 'published' ? 'publicada' : 'guardada'}.`,
      });
      onClose();
    },
    onError: (error) => setServerError(apiMessage(error)),
  });

  const update = (patch: Partial<CompetitionFormValues>) => {
    setValues((current) => ({ ...current, ...patch }));
  };

  /** Fechas escritas por la persona: mandan sobre la precarga de la sede. */
  const updateDate = (field: DateField, value: string) => {
    editedDates.current[field] = true;
    setValues((current) => ({ ...current, [field]: value }));
  };

  function selectSport(sportId: string) {
    const sport = sports.find((item) => item.id === sportId);
    setValues((current) => (sport ? applySport(current, sport) : { ...current, sportId }));
  }

  function toggleTiebreak(code: string) {
    setValues((current) => ({
      ...current,
      tiebreaks: current.tiebreaks.includes(code)
        ? current.tiebreaks.filter((item) => item !== code)
        : [...current.tiebreaks, code],
    }));
  }

  function toggleVenue(venueId: string) {
    setExtraVenues((current) =>
      current.includes(venueId)
        ? current.filter((id) => id !== venueId)
        : [...current, venueId],
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    setServerError(null);
    if (!venueTimeZone) {
      // Sin la zona de la sede las fechas se guardarían en la hora del
      // navegador; es preferible no guardar antes que moverlas de zona.
      setErrors({
        dates: 'Falta la zona horaria de la sede: espera a que cargue para guardar las fechas.',
      });
      return;
    }
    const result = buildCompetitionInput(values, {
      extraVenueIds: extraVenues,
      currency,
      timeZone: venueTimeZone,
    });
    setErrors(result.errors);
    if (!result.input) return;
    mutation.mutate(result.input);
  }

  return (
    <ContentDialog open={open} labelledBy="evento-form-title" onClose={onClose}>
      <div className="content-detail">
        <header className="content-detail-head">
          <div>
            <h2 id="evento-form-title">
              {competition ? 'Configurar competencia' : 'Nueva competencia'}
            </h2>
            <p className="content-detail-sub">
              {competition
                ? 'Los cambios se aplican a la competencia y a sus sedes participantes.'
                : 'Define el deporte, el tipo, las reglas y las sedes que autorizas.'}
            </p>
          </div>
          <button type="button" className="button button-ghost button-compact" onClick={onClose}>
            Cerrar
          </button>
        </header>

        {serverError ? <Alert error={serverError} /> : null}

        <form className="content-form evento-form" onSubmit={submit} noValidate>
          <div className="content-field-row">
            <ContentField id="evento-name" label="Nombre" required error={errors.name}>
              <input
                id="evento-name"
                maxLength={120}
                value={values.name}
                onChange={(event) => update({ name: event.target.value })}
                aria-invalid={Boolean(errors.name) || undefined}
              />
            </ContentField>
            <ContentField id="evento-sport" label="Deporte" required error={errors.sportId}>
              <select
                id="evento-sport"
                value={values.sportId}
                onChange={(event) => selectSport(event.target.value)}
                aria-invalid={Boolean(errors.sportId) || undefined}
              >
                <option value="">Elige un deporte</option>
                {sports.map((sport) => (
                  <option key={sport.id} value={sport.id}>
                    {sport.name}
                  </option>
                ))}
              </select>
            </ContentField>
          </div>

          <fieldset className="content-field">
            <legend>Tipo</legend>
            <div className="content-filters" role="group" aria-label="Tipo de evento">
              {(
                [
                  { id: 'torneo', label: 'Torneo' },
                  { id: 'partido', label: 'Partido único' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={values.type === option.id ? 'is-active' : undefined}
                  aria-pressed={values.type === option.id}
                  onClick={() =>
                    setValues((current) => applyEventType(current, option.id))
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="content-field-hint">
              {values.type === 'partido'
                ? 'Un solo enfrentamiento: la competencia declara la fase «Partido único».'
                : 'Varias fases con inscripción, tabla y partidos.'}
            </p>
          </fieldset>

          <div className="content-field-row">
            <ContentField id="evento-modality" label="Modalidad">
              <select
                id="evento-modality"
                value={values.modality}
                onChange={(event) =>
                  update({ modality: event.target.value as CompetitionFormValues['modality'] })
                }
              >
                <option value="teams">Por equipos</option>
                <option value="individual">Individual</option>
              </select>
            </ContentField>
            <ContentField id="evento-status" label="Estado">
              <select
                id="evento-status"
                value={values.status}
                onChange={(event) =>
                  update({ status: event.target.value as CompetitionFormValues['status'] })
                }
              >
                {STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </ContentField>
          </div>

          <div className="content-field-row">
            <ContentField id="evento-fee" label={`Costo de inscripción (${currency})`} error={errors.fee}>
              <input
                id="evento-fee"
                inputMode="numeric"
                value={values.fee}
                onChange={(event) => update({ fee: event.target.value })}
                aria-invalid={Boolean(errors.fee) || undefined}
              />
            </ContentField>
            <ContentField
              id="evento-duration"
              label="Duración de partido (min)"
              error={errors.duration}
            >
              <input
                id="evento-duration"
                inputMode="numeric"
                value={values.duration}
                onChange={(event) => update({ duration: event.target.value })}
                aria-invalid={Boolean(errors.duration) || undefined}
              />
            </ContentField>
            <ContentField id="evento-visibility" label="Visibilidad">
              <select
                id="evento-visibility"
                value={values.visibility}
                onChange={(event) =>
                  update({
                    visibility: event.target.value as CompetitionFormValues['visibility'],
                  })
                }
              >
                <option value="public">Pública (vitrina y jugadores)</option>
                <option value="private">Privada (solo la sede)</option>
              </select>
            </ContentField>
          </div>

          <fieldset className="content-field">
            <legend>Desempates, en orden</legend>
            <div className="evento-checks">
              {preset.tiebreaks.map((code) => (
                <label key={code} className="evento-check">
                  <input
                    type="checkbox"
                    checked={values.tiebreaks.includes(code)}
                    onChange={() => toggleTiebreak(code)}
                  />
                  {code.replace(/_/g, ' ')}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="content-field-row">
            <ContentField id="evento-phases" label="Fases" required error={errors.phases}>
              <input
                id="evento-phases"
                value={values.phases}
                onChange={(event) => update({ phases: event.target.value })}
                aria-invalid={Boolean(errors.phases) || undefined}
                placeholder="grupos, semifinal, final"
              />
            </ContentField>
            <ContentField id="evento-prize" label="Premio">
              <input
                id="evento-prize"
                maxLength={200}
                value={values.prize}
                onChange={(event) => update({ prize: event.target.value })}
              />
            </ContentField>
          </div>

          <ContentField id="evento-rules" label="Reglas" counter={`${values.rules.length}/4000`}>
            <textarea
              id="evento-rules"
              rows={4}
              maxLength={4000}
              value={values.rules}
              onChange={(event) => update({ rules: event.target.value })}
            />
          </ContentField>

          <div className="content-field-row">
            <ContentField id="evento-closes" label="Cierre de inscripción">
              <input
                id="evento-closes"
                type="datetime-local"
                value={values.registrationClosesAt}
                onChange={(event) => updateDate('registrationClosesAt', event.target.value)}
              />
            </ContentField>
            <ContentField id="evento-starts" label="Inicio">
              <input
                id="evento-starts"
                type="datetime-local"
                value={values.startsAt}
                onChange={(event) => updateDate('startsAt', event.target.value)}
              />
            </ContentField>
            <ContentField id="evento-ends" label="Fin">
              <input
                id="evento-ends"
                type="datetime-local"
                value={values.endsAt}
                onChange={(event) => updateDate('endsAt', event.target.value)}
              />
            </ContentField>
          </div>
          {errors.dates ? (
            <p className="field-error" role="alert">
              {errors.dates}
            </p>
          ) : null}
          {venueTimeZone ? null : (
            <p className="content-field-hint" role="status">
              Las fechas se guardan en el reloj de la sede: se habilitan cuando
              cargue su zona horaria.
            </p>
          )}

          <fieldset className="content-field">
            <legend>Sedes participantes</legend>
            <p className="content-field-hint">
              La sede activa siempre participa. Solo puedes sumar sedes donde tengas
              permiso de gestión de eventos y la capacidad del plan.
            </p>
            <div className="evento-checks">
              {primaryVenue ? (
                <label className="evento-check">
                  <input type="checkbox" checked readOnly disabled />
                  {primaryVenue.name} (sede activa)
                </label>
              ) : null}
              {venues
                .filter((venue) => venue.id !== establishmentId)
                .map((venue) => {
                  const allowed = permissions.authorized.includes(venue.id);
                  return (
                    <label
                      key={venue.id}
                      className={`evento-check${allowed ? '' : ' is-disabled'}`}
                      title={allowed ? undefined : 'No gestionas los eventos de esta sede.'}
                    >
                      <input
                        type="checkbox"
                        checked={extraVenues.includes(venue.id)}
                        disabled={!allowed || permissions.isLoading}
                        onChange={() => toggleVenue(venue.id)}
                      />
                      {venue.name}
                      {allowed ? '' : ' · sin autorización'}
                    </label>
                  );
                })}
            </div>
          </fieldset>

          <div className="content-actions">
            <button type="button" className="button button-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="button button-primary"
              disabled={mutation.isPending || !venueTimeZone}
            >
              {mutation.isPending
                ? 'Guardando…'
                : competition
                  ? 'Guardar cambios'
                  : 'Crear competencia'}
            </button>
          </div>
        </form>
      </div>
    </ContentDialog>
  );
}
