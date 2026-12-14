import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchMyBookings,
  myBookingKeys,
  type Booking,
} from '../api/bookings';
import {
  callErrorMessage,
  callKeys,
  createCall,
  joinCall,
} from '../api/calls';
import { ApiError, shouldRetry } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useCapabilities } from '../auth/useCapabilities';
import { usePermissions } from '../auth/usePermissions';
import { PublicationsShell } from '../components/public/PublicationsShell';
import { useToast } from '../components/ToastProvider';
import {
  CONVOCATORIA_MAX_SLOTS,
  CONVOCATORIA_MIN_SLOTS,
  canJoin,
  convocatoriaState,
  convocatoriaStateLabel,
  formatConvocatoriaDate,
  hasJoined,
  isOrganizer,
  slotsLeft,
  validateConvocatoriaDraft,
  type ConvocatoriaDraft,
} from '../public/convocatorias';
import { convocatoriasMeta, usePageMeta } from '../public/newsSeo';
import { useConvocatorias } from '../public/useConvocatorias';

function emptyDraft(): ConvocatoriaDraft {
  return { description: '', slots: '' };
}

function bookingLabel(booking: Booking): string {
  return `${booking.publicCode} · ${formatConvocatoriaDate(booking.startsAt)}`;
}

/**
 * Reservas propias donde todavía se puede convocar: confirmadas, futuras y que
 * no se usaron en esta sesión. La lista de convocatorias no expone `bookingId`
 * (no viaja dato personal), así que el servidor es quien confirma el 409
 * `CALL_ALREADY_EXISTS` si la reserva ya tenía una.
 */
function eligibleBookings(
  bookings: readonly Booking[],
  launchedBookingIds: ReadonlySet<string>,
  now: number,
): Booking[] {
  return bookings.filter(
    (booking) =>
      booking.status === 'confirmed' &&
      new Date(booking.startsAt).getTime() > now &&
      !launchedBookingIds.has(booking.id),
  );
}

function Launcher({ now }: { now: number }) {
  const { status, user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [bookingId, setBookingId] = useState('');
  const [draft, setDraft] = useState<ConvocatoriaDraft>(emptyDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [launchedBookingIds, setLaunchedBookingIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );

  const bookingsQuery = useQuery({
    queryKey: myBookingKeys.list({ status: 'confirmed', limit: 50 }),
    queryFn: () => fetchMyBookings({ status: 'confirmed', limit: 50 }),
    enabled: status === 'authenticated',
    retry: shouldRetry,
  });

  const bookings = useMemo(
    () =>
      eligibleBookings(bookingsQuery.data?.items ?? [], launchedBookingIds, now),
    [bookingsQuery.data, launchedBookingIds, now],
  );
  const selected = bookings.find((booking) => booking.id === bookingId) ?? null;

  const capabilities = useCapabilities(selected?.establishmentId ?? null);
  const permissions = usePermissions(selected?.establishmentId ?? undefined);

  // Un jugador no es miembro de la sede donde reservó, así que el endpoint de
  // capacidades puede responder 403: en ese caso no se conoce el plan y la
  // decisión queda en el servidor (`CAPABILITY_DENIED`). Si el contexto sí se
  // pudo leer, se oculta el formulario para no ofrecer una acción imposible.
  // Un 5xx al leer el plan no acredita la capacidad: el formulario no se monta
  // y el aviso es recuperable. Un 403 (el jugador no es miembro de la sede) sí
  // deja decidir a la API, que responde `CAPABILITY_DENIED` al lanzar.
  const capabilityUnavailable =
    capabilities.error instanceof ApiError && capabilities.error.status >= 500;
  const capabilityKnown = Boolean(capabilities.context);
  const missingPlan =
    capabilities.contractMissing ||
    capabilityUnavailable ||
    (capabilityKnown && !capabilities.requireCapability('convocatorias.lanzar'));
  const unknownCapability = Boolean(capabilities.error) && !capabilityUnavailable;

  const checking = Boolean(selected) && (capabilities.isLoading || permissions.isLoading);
  const missingPermission =
    Boolean(selected) &&
    !checking &&
    !permissions.requirePermission('call:create', { scope: 'own' });
  const canLaunch =
    Boolean(selected) && !checking && !missingPlan && !missingPermission;

  const create = useMutation({
    mutationFn: (input: { bookingId: string; description: string; slots: number }) =>
      createCall(input.bookingId, {
        description: input.description,
        slots: input.slots,
      }),
    onSuccess: (created) => {
      toast.success({
        title: 'Convocatoria lanzada',
        message: 'Los demás jugadores ya pueden adherirse a tus cupos.',
      });
      setDraft(emptyDraft());
      setErrors({});
      setBookingId('');
      if (created.bookingId) {
        setLaunchedBookingIds((current) => new Set(current).add(created.bookingId!));
      }
      // El servidor devuelve la convocatoria creada; la lista se refresca para
      // que otras pantallas y el cupo real coincidan.
      queryClient.setQueryData(callKeys.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: callKeys.list() });
    },
    onError: (error) => {
      toast.error({ message: callErrorMessage(error, 'create') });
    },
  });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !user || !canLaunch || create.isPending) return;

    const nextErrors = validateConvocatoriaDraft(draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    create.mutate({
      bookingId: selected.id,
      description: draft.description.trim(),
      slots: Number(draft.slots),
    });
  };

  return (
    <section className="panel convocatoria-launcher" aria-labelledby="launcher-title">
      <div className="panel-heading">
        <h2 id="launcher-title">Lanzar convocatoria</h2>
        <span className="pill pill-muted">Desde tu reserva</span>
      </div>

      {status !== 'authenticated' ? (
        <p className="dash-empty">
          Inicia sesión para lanzar una convocatoria desde una de tus reservas.{' '}
          <a className="text-link" href="/login">
            Entrar
          </a>
        </p>
      ) : bookingsQuery.isPending ? (
        <p className="dash-empty" role="status">
          Cargando tus reservas…
        </p>
      ) : bookingsQuery.isError ? (
        <>
          <p className="dash-form-error">
            {callErrorMessage(bookingsQuery.error, 'list')}
          </p>
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void bookingsQuery.refetch()}
          >
            Reintentar
          </button>
        </>
      ) : bookings.length === 0 ? (
        <p className="dash-empty">
          No tienes reservas propias confirmadas y futuras para convocar. Cuando
          reserves una cancha podrás abrir cupos desde aquí.
        </p>
      ) : (
        <>
          <div className="content-field">
            <div className="content-field-head">
              <label htmlFor="convocatoria-booking">Reserva</label>
            </div>
            <select
              id="convocatoria-booking"
              value={bookingId}
              onChange={(event) => {
                setBookingId(event.target.value);
                setErrors({});
              }}
            >
              <option value="">Selecciona una reserva</option>
              {bookings.map((booking) => (
                <option key={booking.id} value={booking.id}>
                  {bookingLabel(booking)}
                </option>
              ))}
            </select>
          </div>

          {checking ? (
            <p className="dash-empty" role="status">
              Comprobando tu plan…
            </p>
          ) : null}

          {missingPlan ? (
            <p className="dash-empty">
              El plan de esta sede no incluye convocatorias. No mostramos el
              formulario porque la API rechazaría la acción.
            </p>
          ) : null}

          {missingPermission ? (
            <p className="dash-empty">
              Tu grupo no tiene permiso para lanzar convocatorias.
            </p>
          ) : null}

          {capabilityUnavailable ? (
            <>
              <p className="dash-empty">
                La API respondió con un error al leer el plan de esta sede, así que
                no mostramos el formulario: no podemos confirmar que incluya
                convocatorias.
              </p>
              <button
                type="button"
                className="button button-ghost button-compact"
                onClick={() => void capabilities.refetch()}
              >
                Reintentar plan
              </button>
            </>
          ) : null}

          {unknownCapability && !missingPermission ? (
            <p className="dash-empty">
              No pudimos leer el plan de esta sede: si no incluye convocatorias,
              la API lo dirá al lanzarla.
            </p>
          ) : null}

          {canLaunch ? (
            <form className="content-form" onSubmit={submit} noValidate>
              <div className="content-field">
                <div className="content-field-head">
                  <label htmlFor="convocatoria-description">Descripción</label>
                  <span className="content-counter">
                    {draft.description.length}/1000
                  </span>
                </div>
                <textarea
                  id="convocatoria-description"
                  rows={4}
                  maxLength={1000}
                  value={draft.description}
                  aria-invalid={Boolean(errors.description) || undefined}
                  aria-describedby={
                    errors.description ? 'convocatoria-description-error' : undefined
                  }
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, description: event.target.value }))
                  }
                />
                {errors.description ? (
                  <span
                    id="convocatoria-description-error"
                    className="field-error"
                    role="alert"
                  >
                    {errors.description}
                  </span>
                ) : null}
              </div>

              <div className="content-field">
                <div className="content-field-head">
                  <label htmlFor="convocatoria-slots">Cupos</label>
                  <span className="content-counter">
                    {CONVOCATORIA_MIN_SLOTS}–{CONVOCATORIA_MAX_SLOTS}
                  </span>
                </div>
                <input
                  id="convocatoria-slots"
                  type="number"
                  min={CONVOCATORIA_MIN_SLOTS}
                  max={CONVOCATORIA_MAX_SLOTS}
                  value={draft.slots}
                  aria-invalid={Boolean(errors.slots) || undefined}
                  aria-describedby={errors.slots ? 'convocatoria-slots-error' : undefined}
                  onChange={(event) =>
                    setDraft((current) => ({
                      ...current,
                      slots: event.target.value === '' ? '' : Number(event.target.value),
                    }))
                  }
                />
                {errors.slots ? (
                  <span id="convocatoria-slots-error" className="field-error" role="alert">
                    {errors.slots}
                  </span>
                ) : null}
              </div>

              <div className="content-actions">
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={create.isPending}
                >
                  {create.isPending ? 'Lanzando…' : 'Lanzar convocatoria'}
                </button>
              </div>
            </form>
          ) : null}
        </>
      )}
    </section>
  );
}

export function PublicConvocatoriasPage() {
  const { status, user } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const {
    ready,
    isError,
    error,
    items,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useConvocatorias(status === 'authenticated');
  const now = useMemo(() => new Date(), []);
  const meta = useMemo(() => convocatoriasMeta(), []);
  usePageMeta(meta);

  const join = useMutation({
    mutationFn: (callId: string) => joinCall(callId),
    onSuccess: (updated) => {
      toast.success({ title: 'Estás dentro', message: 'Tu cupo quedó reservado.' });
      queryClient.setQueryData(callKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: callKeys.list() });
    },
    onError: (joinError) => {
      toast.error({ message: callErrorMessage(joinError, 'join') });
      // El 409 puede dejar el cupo real distinto: se refresca la lista.
      void queryClient.invalidateQueries({ queryKey: callKeys.list() });
    },
  });

  return (
    <PublicationsShell current="convocatorias">
      <section className="public-hero">
        <p className="eyebrow eyebrow-dark">Jugadores</p>
        <h1>Convocatorias</h1>
        <p>
          Reservas que buscan jugadores. Únete mientras queden cupos; la lista se
          cierra al completarse.
        </p>
      </section>

      <Launcher now={now.getTime()} />

      <section className="convocatorias-list" aria-labelledby="convocatorias-title">
        <div className="panel-heading">
          <h2 id="convocatorias-title">Convocatorias publicadas</h2>
          <span className="pill pill-muted">{items.length}</span>
        </div>

        {status !== 'authenticated' ? (
          <div className="news-empty-block">
            <p className="news-empty">
              Inicia sesión para ver las convocatorias y unirte a una.
            </p>
            <p className="news-empty-hint">
              Las convocatorias necesitan una cuenta: es la forma de saber quién
              ocupa cada cupo.
            </p>
            <a className="button button-primary" href="/login">
              Iniciar sesión
            </a>
          </div>
        ) : isError ? (
          <div className="news-empty-block">
            <p className="news-empty" role="alert">
              {callErrorMessage(error, 'list')}
            </p>
            <button type="button" className="button button-ghost" onClick={refetch}>
              Reintentar
            </button>
          </div>
        ) : !ready ? (
          <p className="dash-empty" role="status">
            Cargando convocatorias…
          </p>
        ) : items.length === 0 ? (
          <div className="news-empty-block">
            <p className="news-empty">Todavía no hay convocatorias abiertas.</p>
            <p className="news-empty-hint">
              Cuando un jugador abra cupos desde su reserva, aparecerá aquí. No
              mostramos convocatorias de ejemplo.
            </p>
          </div>
        ) : (
          <>
            <ul className="convocatorias-grid">
              {items.map((item) => {
                const state = convocatoriaState(item);
                const owner = isOrganizer(item, user?.id);
                const joined = hasJoined(item, user?.id);
                const check = canJoin(item, user?.id);
                return (
                  <li key={item.id}>
                    <article className="convocatoria-card">
                      <div className="news-meta">
                        <span className={`pill ${state === 'open' ? 'pill-ok' : 'pill-muted'}`}>
                          {convocatoriaStateLabel(state)}
                        </span>
                        <time dateTime={item.createdAt}>
                          Publicada el {formatConvocatoriaDate(item.createdAt)}
                        </time>
                      </div>
                      <h3>{item.description}</h3>
                      <p className="convocatoria-slots">
                        {item.joinedCount}/{item.slots} cupos · quedan{' '}
                        {slotsLeft(item)}
                      </p>
                      {owner ? (
                        <p className="dash-empty">La lanzaste tú.</p>
                      ) : joined ? (
                        <p className="dash-empty">Ya estás anotado.</p>
                      ) : (
                        <button
                          type="button"
                          className="button button-primary"
                          disabled={!check.ok || (join.isPending && join.variables === item.id)}
                          onClick={() => join.mutate(item.id)}
                        >
                          {check.ok
                            ? join.isPending && join.variables === item.id
                              ? 'Uniéndote…'
                              : 'Unirme'
                            : check.reason === 'FULL'
                              ? 'Cupos completos'
                              : convocatoriaStateLabel(state)}
                        </button>
                      )}
                    </article>
                  </li>
                );
              })}
            </ul>
            {hasNextPage ? (
              <button
                type="button"
                className="button button-ghost"
                onClick={fetchNextPage}
                disabled={isFetchingNextPage}
              >
                {isFetchingNextPage ? 'Cargando…' : 'Cargar más convocatorias'}
              </button>
            ) : null}
          </>
        )}
      </section>
    </PublicationsShell>
  );
}
