import { currencyExponent } from '../lib/money';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { shouldRetry } from '../api/client';
import {
  accessErrorMessage,
  establishmentKeys,
  fetchEstablishment,
  fetchMyEstablishments,
  fetchSpaceAvailability,
  fetchSpaces,
  type SpaceAvailability,
  type SpaceStatus,
  type SpaceSummary,
} from '../api/establishments';
import { Alert } from '../components/Alert';
import { AppHeader } from '../components/AppHeader';
import { Field } from '../components/Field';
import { FullPageLoader } from '../components/FullPageLoader';
import { CourtForm } from '../components/dashboard/CourtForm';

const SPACE_STATUS_LABELS: Record<SpaceStatus, string> = {
  active: 'Activa',
  inactive: 'Inactiva',
  maintenance: 'Mantenimiento',
};

const SPACE_STATUS_BADGES: Record<SpaceStatus, string> = {
  active: 'badge-ok',
  inactive: 'badge-muted',
  maintenance: 'badge-warn',
};

function formatMoney(minor: string | number, currency?: string): string {
  if (!currency) return '—';
  const amount = Number(minor) / 10 ** currencyExponent(currency);
  if (!Number.isFinite(amount)) return '—';
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString('es-CO')} ${currency}`;
  }
}

function formatSlotTime(instant: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(instant));
  } catch {
    return instant.slice(11, 16);
  }
}

function formatDateLabel(date: string): string {
  const parsed = new Date(`${date}T12:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

function todayInTimeZone(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const pick = (type: string) =>
      parts.find((part) => part.type === type)?.value;
    const year = pick('year');
    const month = pick('month');
    const day = pick('day');
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Unsupported timezone: fall back to the browser date.
  }
  return new Date().toISOString().slice(0, 10);
}

interface SpaceCardProps {
  space: SpaceSummary;
  currency?: string;
  canManage: boolean;
  onEdit: (space: SpaceSummary) => void;
  onShowAvailability: (space: SpaceSummary) => void;
}

function SpaceCard({
  space,
  currency,
  canManage,
  onEdit,
  onShowAvailability,
}: SpaceCardProps) {
  return (
    <article className="space-card">
      <div className="space-card-heading">
        <div>
          <h3>{space.name}</h3>
          <p className="venue-slug">/{space.slug}</p>
        </div>
        <span className={`badge ${SPACE_STATUS_BADGES[space.status]}`}>
          {SPACE_STATUS_LABELS[space.status]}
        </span>
      </div>

      <dl className="space-facts">
        <div>
          <dt>Deporte</dt>
          <dd>{space.sport ?? 'Sin definir'}</dd>
        </div>
        <div>
          <dt>Franja</dt>
          <dd>{space.slotMinutes} min</dd>
        </div>
        <div>
          <dt>Buffer</dt>
          <dd>{space.bufferMinutes} min</dd>
        </div>
        <div>
          <dt>Tarifa base</dt>
          <dd>
            {space.basePriceMinor
              ? formatMoney(space.basePriceMinor, currency)
              : 'Sin definir'}
          </dd>
        </div>
      </dl>

      <div className="space-card-actions">
        <button
          className="button button-ghost button-compact"
          type="button"
          onClick={() => onShowAvailability(space)}
        >
          Ver disponibilidad
        </button>
        {canManage && (
          <button
            className="button button-primary button-compact"
            type="button"
            onClick={() => onEdit(space)}
          >
            Editar
          </button>
        )}
      </div>
    </article>
  );
}

function AvailabilityResult({
  availability,
}: {
  availability: SpaceAvailability;
}) {
  return (
    <div className="availability-result">
      <p className="availability-meta">
        {formatDateLabel(availability.date)} · Zona horaria{' '}
        {availability.timezone}
      </p>

      {availability.slots.length === 0 ? (
        <div className="empty-state empty-state-inline">
          <p>
            No hay franjas disponibles para esta fecha. Puede que la cancha no
            tenga horario configurado, esté cerrada ese día o todas las franjas
            estén reservadas.
          </p>
        </div>
      ) : (
        <>
          <ul className="slot-grid">
            {availability.slots.map((slot) => (
              <li className="slot-card" key={slot.startsAt}>
                <span className="slot-time">
                  {formatSlotTime(slot.startsAt, availability.timezone)} –{' '}
                  {formatSlotTime(slot.endsAt, availability.timezone)}
                </span>
                <span className="slot-price">
                  {slot.priceMinor === '0'
                    ? 'Sin tarifa configurada'
                    : formatMoney(slot.priceMinor, slot.currency)}
                </span>
                <span
                  className={
                    slot.available ? 'badge badge-ok' : 'badge badge-muted'
                  }
                >
                  {slot.available ? 'Disponible' : 'No disponible'}
                </span>
              </li>
            ))}
          </ul>
          <p className="inline-meta">
            Solo se muestran las franjas libres; las reservadas no aparecen.
          </p>
        </>
      )}
    </div>
  );
}

export function SpacesPage() {
  const { establishmentId = '' } = useParams<{ establishmentId: string }>();

  const mineQuery = useQuery({
    queryKey: establishmentKeys.mine,
    queryFn: fetchMyEstablishments,
    retry: shouldRetry,
  });

  const membership = mineQuery.data?.find(
    (item) => item.id === establishmentId && item.status === 'active',
  );

  const detailQuery = useQuery({
    queryKey: establishmentKeys.detail(establishmentId),
    queryFn: () => fetchEstablishment(establishmentId),
    enabled: Boolean(membership),
    retry: shouldRetry,
  });

  const spacesQuery = useQuery({
    queryKey: establishmentKeys.spaces(establishmentId),
    queryFn: () => fetchSpaces(establishmentId),
    enabled: Boolean(membership),
    retry: shouldRetry,
  });

  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);
  const [date, setDate] = useState('');
  const [formMode, setFormMode] = useState<'closed' | 'create' | 'edit'>(
    'closed',
  );
  const [editingSpace, setEditingSpace] = useState<SpaceSummary | null>(null);

  const spaces = spacesQuery.data ?? [];
  const establishment = detailQuery.data;
  // Sin la ficha de la sede no hay moneda real: no se asume COP en ningún importe.
  const venueCurrency = establishment?.currency;
  const canManage = membership?.groups.includes('owner') ?? false;

  const effectiveSpaceId =
    selectedSpaceId && spaces.some((space) => space.id === selectedSpaceId)
      ? selectedSpaceId
      : (spaces[0]?.id ?? '');

  const effectiveDate =
    date || (establishment ? todayInTimeZone(establishment.timezone) : '');

  const availabilityQuery = useQuery({
    queryKey: establishmentKeys.availability(
      establishmentId,
      effectiveSpaceId,
      effectiveDate,
    ),
    queryFn: () =>
      fetchSpaceAvailability(establishmentId, effectiveSpaceId, effectiveDate),
    enabled: Boolean(
      membership && effectiveSpaceId && effectiveDate && !detailQuery.error,
    ),
    retry: shouldRetry,
  });

  if (mineQuery.isPending) {
    return <FullPageLoader label="Cargando tus sedes…" />;
  }

  if (mineQuery.error) {
    return (
      <div className="app-shell">
        <AppHeader />
        <main className="app-main">
          <Alert error={accessErrorMessage(mineQuery.error) ?? mineQuery.error} />
          <div className="inline-actions">
            <button
              className="button button-ghost button-compact"
              type="button"
              onClick={() => void mineQuery.refetch()}
              disabled={mineQuery.isFetching}
            >
              {mineQuery.isFetching ? 'Reintentando…' : 'Reintentar'}
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (!membership) {
    return (
      <div className="app-shell">
        <AppHeader />
        <main className="app-main">
          <section className="panel empty-state" aria-labelledby="denied-title">
            <p className="eyebrow">Acceso restringido</p>
            <h1 id="denied-title">No puedes ver esta sede</h1>
            <p>
              Tu cuenta no tiene una membresía activa en este establecimiento.
              Si crees que es un error, pide a un dueño que revise tu acceso.
            </p>
            <Link className="button button-ghost button-compact" to="/panel">
              Volver a mis sedes
            </Link>
          </section>
        </main>
      </div>
    );
  }

  if (detailQuery.isPending || spacesQuery.isPending) {
    return <FullPageLoader label="Cargando la sede…" />;
  }

  const openCreate = () => {
    setEditingSpace(null);
    setFormMode('create');
  };

  const openEdit = (space: SpaceSummary) => {
    setEditingSpace(space);
    setFormMode('edit');
  };

  const closeForm = () => {
    setFormMode('closed');
    setEditingSpace(null);
  };

  const showAvailability = (space: SpaceSummary) => {
    setSelectedSpaceId(space.id);
    document
      .getElementById('disponibilidad')
      ?.scrollIntoView({ block: 'start' });
  };

  const venueName = establishment?.name ?? membership.name;

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-main">
        <section className="dash-page spaces-page">
        <nav className="breadcrumb" aria-label="Ruta de navegación">
          <Link to="/panel">Panel</Link>
          <span aria-hidden="true">/</span>
          <span>{venueName}</span>
        </nav>

        <header className="dash-page-head spaces-head">
          <div>
            <p className="eyebrow">Espacios de la sede</p>
            <h1>{venueName}</h1>
            <p>
              Administra las canchas y consulta las franjas libres por fecha.
            </p>
          </div>
          {canManage && (
            <button
              className="button button-primary button-compact"
              type="button"
              onClick={openCreate}
            >
              Nueva cancha
            </button>
          )}
        </header>

        {establishment && establishment.status !== 'active' && (
          <div className="notice notice-warn" role="status">
            Esta sede está {establishment.status === 'pending'
              ? 'pendiente de activación'
              : 'suspendida'}
            . Algunas acciones pueden fallar hasta que se active.
          </div>
        )}

        {!canManage && (
          <div className="notice" role="status">
            Tu membresía es de solo lectura: puedes consultar espacios y
            disponibilidad, pero no crear ni editar canchas.
          </div>
        )}

        <Alert
          error={
            detailQuery.error
              ? (accessErrorMessage(detailQuery.error) ?? detailQuery.error)
              : spacesQuery.error
                ? (accessErrorMessage(spacesQuery.error) ?? spacesQuery.error)
                : null
          }
        />
        {Boolean(detailQuery.error || spacesQuery.error) && (
          <div className="inline-actions">
            <button
              className="button button-ghost button-compact"
              type="button"
              onClick={() => {
                void detailQuery.refetch();
                void spacesQuery.refetch();
              }}
              disabled={detailQuery.isFetching || spacesQuery.isFetching}
            >
              {detailQuery.isFetching || spacesQuery.isFetching
                ? 'Reintentando…'
                : 'Reintentar'}
            </button>
          </div>
        )}

        {formMode !== 'closed' && venueCurrency && (
          <CourtForm
            key={formMode === 'edit' ? editingSpace?.id : 'create'}
            establishmentId={establishmentId}
            currency={venueCurrency}
            space={formMode === 'edit' ? editingSpace : null}
            onClose={closeForm}
            onSaved={(saved) => {
              closeForm();
              setSelectedSpaceId(saved.id);
            }}
          />
        )}
        {formMode !== 'closed' && !venueCurrency && (
          <p className="notice notice-warn" role="status">
            No pudimos cargar la moneda de la sede. Reintenta para crear o editar canchas.
          </p>
        )}

        <section className="dash-card" aria-labelledby="spaces-title">
          <div className="dash-card-head">
            <h2 id="spaces-title">Canchas</h2>
            <span className="pill pill-muted">{spaces.length}</span>
          </div>

          {spacesQuery.isFetching && !spacesQuery.isPending && (
            <p className="inline-meta" role="status">
              Actualizando canchas…
            </p>
          )}

          {spaces.length === 0 ? (
            <div className="empty-state empty-state-inline">
              <p>
                Esta sede todavía no tiene canchas. Crea la primera para
                empezar a recibir reservas.
              </p>
              {canManage && (
                <button
                  className="button button-primary button-compact"
                  type="button"
                  onClick={openCreate}
                >
                  Crear la primera cancha
                </button>
              )}
            </div>
          ) : (
            <div className="space-grid">
              {spaces.map((space) => (
                <SpaceCard
                  key={space.id}
                  space={space}
                  currency={venueCurrency}
                  canManage={canManage}
                  onEdit={openEdit}
                  onShowAvailability={showAvailability}
                />
              ))}
            </div>
          )}
        </section>

        <section
          className="dash-card availability-panel"
          id="disponibilidad"
          aria-labelledby="availability-title"
        >
          <div className="dash-card-head">
            <h2 id="availability-title">Disponibilidad por fecha</h2>
            {establishment && (
              <span className="pill pill-muted">{establishment.timezone}</span>
            )}
          </div>

          {spaces.length === 0 ? (
            <p className="inline-meta">
              Crea una cancha para consultar su disponibilidad.
            </p>
          ) : (
            <>
              <div className="availability-controls">
                <div className="field">
                  <label htmlFor="availability-space">Cancha</label>
                  <select
                    id="availability-space"
                    value={effectiveSpaceId}
                    onChange={(event) => setSelectedSpaceId(event.target.value)}
                  >
                    {spaces.map((space) => (
                      <option key={space.id} value={space.id}>
                        {space.name}
                      </option>
                    ))}
                  </select>
                </div>
                <Field
                  label="Fecha"
                  name="availability-date"
                  type="date"
                  value={effectiveDate}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>

              {availabilityQuery.isPending ? (
                <div
                  className="page-loader page-loader-inline"
                  role="status"
                  aria-live="polite"
                >
                  <span className="spinner" aria-hidden="true" />
                  <span>Consultando disponibilidad…</span>
                </div>
              ) : availabilityQuery.error ? (
                <>
                  <Alert
                    error={
                      accessErrorMessage(availabilityQuery.error) ??
                      availabilityQuery.error
                    }
                  />
                  <div className="inline-actions">
                    <button
                      className="button button-ghost button-compact"
                      type="button"
                      onClick={() => void availabilityQuery.refetch()}
                      disabled={availabilityQuery.isFetching}
                    >
                      {availabilityQuery.isFetching
                        ? 'Reintentando…'
                        : 'Reintentar'}
                    </button>
                  </div>
                </>
              ) : availabilityQuery.data ? (
                <AvailabilityResult availability={availabilityQuery.data} />
              ) : null}
            </>
          )}
        </section>
        </section>
      </main>

      <footer className="app-footer">
        <span>Panel del establecimiento · Fase de validación</span>
        <Link className="text-link" to="/panel">
          Mis sedes
        </Link>
      </footer>
    </div>
  );
}