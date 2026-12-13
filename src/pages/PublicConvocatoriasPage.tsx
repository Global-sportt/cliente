import { useMemo, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  fetchMyBookings,
  myBookingKeys,
  type Booking,
} from '../api/bookings';
import { shouldRetry } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useCapabilities } from '../auth/useCapabilities';
import { usePermissions } from '../auth/usePermissions';
import { PublicShell } from '../components/public/PublicShell';
import { useToast } from '../components/ToastProvider';
import {
  findConvocatoriaByBooking,
  joinConvocatoria,
  launchConvocatoria,
} from '../mocks/convocatoriasStore';
import {
  CONVOCATORIA_MAX_SLOTS,
  CONVOCATORIA_MIN_SLOTS,
  convocatoriaState,
  convocatoriaStateLabel,
  formatConvocatoriaDate,
  joinReasonMessage,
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

function eligibleBookings(bookings: readonly Booking[], now: number): Booking[] {
  return bookings.filter(
    (booking) =>
      booking.status === 'confirmed' &&
      new Date(booking.startsAt).getTime() > now &&
      !findConvocatoriaByBooking(booking.id),
  );
}

function Launcher({ now }: { now: number }) {
  const { status, user } = useAuth();
  const toast = useToast();
  const [bookingId, setBookingId] = useState('');
  const [draft, setDraft] = useState<ConvocatoriaDraft>(emptyDraft);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const bookingsQuery = useQuery({
    queryKey: myBookingKeys.list({ status: 'confirmed', limit: 50 }),
    queryFn: () => fetchMyBookings({ status: 'confirmed', limit: 50 }),
    enabled: status === 'authenticated',
    retry: shouldRetry,
  });

  const bookings = useMemo(
    () => eligibleBookings(bookingsQuery.data?.items ?? [], now),
    [bookingsQuery.data, now],
  );
  const selected = bookings.find((booking) => booking.id === bookingId) ?? null;

  const capabilities = useCapabilities(selected?.establishmentId ?? null);
  const permissions = usePermissions(selected?.establishmentId ?? undefined);

  const checking = Boolean(selected) && (capabilities.isLoading || permissions.isLoading);
  const canLaunch =
    Boolean(selected) &&
    !checking &&
    capabilities.requireCapability('convocatorias.lanzar') &&
    permissions.requirePermission('call:create', { scope: 'own' });

  const missingPlan =
    Boolean(selected) && !checking && !capabilities.requireCapability('convocatorias.lanzar');
  const missingPermission =
    Boolean(selected) &&
    !checking &&
    capabilities.requireCapability('convocatorias.lanzar') &&
    !permissions.requirePermission('convocatorias:create', { scope: 'own' });

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected || !user || !canLaunch) return;

    const nextErrors = validateConvocatoriaDraft(draft);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    launchConvocatoria({
      establishmentId: selected.establishmentId,
      bookingId: selected.id,
      spaceName: null,
      startsAt: selected.startsAt,
      description: draft.description,
      slots: Number(draft.slots),
      createdByUserId: user.id,
    });
    toast.success({
      title: 'Convocatoria lanzada',
      message: `Ya pueden unirse a tu reserva ${selected.publicCode}.`,
    });
    setDraft(emptyDraft());
    setErrors({});
    setBookingId('');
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
            No pudimos cargar tus reservas. Intenta de nuevo.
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
              Tu grupo no tiene permiso para lanzar convocatorias en esta sede.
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
                <button type="submit" className="button button-primary">
                  Lanzar convocatoria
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
  const { ready, items } = useConvocatorias();
  const now = useMemo(() => new Date(), []);
  const meta = useMemo(() => convocatoriasMeta(), []);
  usePageMeta(meta);

  const join = (id: string) => {
    if (!user) return;
    const result = joinConvocatoria(id, user.id, now);
    if (result.ok) {
      toast.success({ title: 'Estás dentro', message: 'Tu cupo quedó reservado.' });
      return;
    }
    toast.error({ message: joinReasonMessage(result.reason) });
  };

  return (
    <PublicShell current="convocatorias">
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

        {!ready ? (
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
          <ul className="convocatorias-grid">
            {items.map((item) => {
              const state = convocatoriaState(item, now);
              const owner = user?.id === item.createdByUserId;
              const joined = Boolean(user && item.participants.includes(user.id));
              return (
                <li key={item.id}>
                  <article className="convocatoria-card">
                    <div className="news-meta">
                      <span className={`pill ${state === 'open' ? 'pill-ok' : 'pill-muted'}`}>
                        {convocatoriaStateLabel(state)}
                      </span>
                      <time dateTime={item.startsAt}>
                        {formatConvocatoriaDate(item.startsAt)}
                      </time>
                    </div>
                    <h3>{item.description}</h3>
                    <p className="convocatoria-slots">
                      {item.participants.length}/{item.slots} cupos · quedan{' '}
                      {slotsLeft(item)}
                    </p>
                    {status !== 'authenticated' ? (
                      <a className="button button-primary" href="/login">
                        Inicia sesión para unirte
                      </a>
                    ) : owner ? (
                      <p className="dash-empty">La lanzaste tú.</p>
                    ) : joined ? (
                      <p className="dash-empty">Ya estás anotado.</p>
                    ) : (
                      <button
                        type="button"
                        className="button button-primary"
                        disabled={state !== 'open'}
                        onClick={() => join(item.id)}
                      >
                        {state === 'open' ? 'Unirme' : convocatoriaStateLabel(state)}
                      </button>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </PublicShell>
  );
}
