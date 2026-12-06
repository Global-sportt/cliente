import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { BookingStatus, PaymentMethod } from '../api/bookings';
import { useMemberships } from '../auth/useMemberships';
import { Alert } from '../components/Alert';
import { AppHeader } from '../components/AppHeader';
import { FullPageLoader } from '../components/FullPageLoader';
import { useEstablishmentRecaudo } from './useEstablishmentRecaudo';

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
};

const PAYMENT_BADGES: Record<PaymentMethod, string> = {
  cash: 'badge-ok',
  transfer: 'badge-warn',
  card: 'badge-muted',
};

const STATUS_LABELS: Record<BookingStatus, string> = {
  pending_payment: 'Pendiente de pago',
  confirmed: 'Confirmada',
  checked_in: 'En curso',
  completed: 'Completada',
  cancelled: 'Cancelada',
  expired: 'Expirada',
  no_show: 'No asistió',
};

const STATUS_BADGES: Record<BookingStatus, string> = {
  pending_payment: 'badge-warn',
  confirmed: 'badge-ok',
  checked_in: 'badge-ok',
  completed: 'badge-ok',
  cancelled: 'badge-muted',
  expired: 'badge-muted',
  no_show: 'badge-warn',
};

function formatMoney(minor: bigint | string, currency: string): string {
  let amount = 0;
  try {
    amount = Number(typeof minor === 'bigint' ? minor : BigInt(minor)) / 100;
  } catch {
    amount = 0;
  }
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${amount.toLocaleString('es-CO')} ${currency}`;
  }
}

function formatDay(instant: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('es-CO', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone,
    }).format(new Date(instant));
  } catch {
    return instant.slice(0, 10);
  }
}

function formatTime(instant: string, timeZone: string): string {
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

export function CollectionsPage() {
  const { establishmentId = '' } = useParams();
  const navigate = useNavigate();
  const access = useMemberships();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);

  const recaudo = useEstablishmentRecaudo(establishmentId, range);
  const {
    view,
    from,
    to,
    rangeInvalid,
    establishmentQuery,
    isInitialPending,
    isRecaudoLoading,
    isRecaudoFetching,
  } = recaudo;

  const activeMemberships = access.memberships.filter(
    (membership) => membership.status === 'active',
  );

  const totalsPending = isRecaudoLoading;

  if (isInitialPending) {
    return <FullPageLoader label="Cargando el recaudo…" />;
  }

  if (recaudo.error) {
    return (
      <div className="app-shell">
        <AppHeader />
        <main className="app-main">
          <Alert error={recaudo.error} />
          <div className="inline-actions">
            <button
              className="button button-ghost button-compact"
              type="button"
              onClick={() => void recaudo.refetch()}
            >
              Reintentar
            </button>
          </div>
        </main>
      </div>
    );
  }

  const totals = view.totalsByPaymentMethod;
  const currency = view.currency;

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-main">
        <section className="app-hero">
          <div>
            <p className="eyebrow">Panel del establecimiento</p>
            <h1>Recaudo</h1>
            <p className="app-hero-lede">
              Reservas recibidas, tipo de pago y totales de{' '}
              {establishmentQuery.data?.name ?? 'la sede'}.
            </p>
          </div>
          <div className="session-badge">
            <span className="status-dot" aria-hidden="true" />
            <div>
              <strong>{view.movements.length} reservas</strong>
              <span>
                {view.periodFrom} a {view.periodTo}
              </span>
            </div>
          </div>
        </section>

        <section className="panel report-filters" aria-labelledby="filters-title">
          <div className="panel-heading">
            <h2 id="filters-title">Filtros</h2>
            {range && (
              <button
                className="button button-ghost button-compact"
                type="button"
                onClick={() => setRange(null)}
              >
                Mes actual
              </button>
            )}
          </div>
          <div className="filter-grid">
            {activeMemberships.length > 1 && (
              <label className="filter-field">
                <span>Establecimiento</span>
                <select
                  value={establishmentId}
                  onChange={(event) =>
                    navigate(`/panel/${event.target.value}/recaudo`)
                  }
                >
                  {activeMemberships.map((membership) => (
                    <option key={membership.id} value={membership.id}>
                      {membership.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="filter-field">
              <span>Desde</span>
              <input
                type="date"
                value={from}
                max={to}
                onChange={(event) =>
                  setRange({ from: event.target.value, to })
                }
              />
            </label>
            <label className="filter-field">
              <span>Hasta</span>
              <input
                type="date"
                value={to}
                min={from}
                onChange={(event) =>
                  setRange({ from, to: event.target.value })
                }
              />
            </label>
          </div>
          {rangeInvalid && (
            <p className="filter-warning">
              La fecha inicial no puede ser posterior a la final.
            </p>
          )}
        </section>

        <section
          className="report-summary"
          aria-label="Totales por tipo de pago"
          aria-busy={totalsPending || isRecaudoFetching || undefined}
        >
          {isRecaudoFetching && !totalsPending ? (
            <p className="filter-warning">Actualizando totales…</p>
          ) : null}
          <article className="report-card report-card-total">
            <p className="eyebrow">Total recaudado</p>
            <strong>
              {totalsPending
                ? '—'
                : formatMoney(view.collectedMinor, currency)}
            </strong>
            <span>
              {totalsPending
                ? 'Calculando…'
                : `${view.collectedCount} reservas que suman`}
            </span>
          </article>
          <article className="report-card">
            <p className="eyebrow">Efectivo</p>
            <strong>
              {totalsPending
                ? '—'
                : formatMoney(totals.cash.totalMinor, currency)}
            </strong>
            <span>
              {totalsPending ? '—' : `${totals.cash.count} reservas`}
            </span>
          </article>
          <article className="report-card">
            <p className="eyebrow">Transferencia</p>
            <strong>
              {totalsPending
                ? '—'
                : formatMoney(totals.transfer.totalMinor, currency)}
            </strong>
            <span>
              {totalsPending ? '—' : `${totals.transfer.count} reservas`}
            </span>
          </article>
          <article className="report-card">
            <p className="eyebrow">Tarjeta</p>
            <strong>
              {totalsPending
                ? '—'
                : formatMoney(totals.card.totalMinor, currency)}
            </strong>
            <span>
              {totalsPending ? '—' : `${totals.card.count} reservas`}
            </span>
          </article>
          <article className="report-card report-card-muted">
            <p className="eyebrow">Canceladas</p>
            <strong>
              {totalsPending
                ? '—'
                : formatMoney(view.cancelledMinor, currency)}
            </strong>
            <span>
              {totalsPending
                ? '—'
                : `${view.cancelledCount} reservas no suman`}
            </span>
          </article>
        </section>

        <section
          className="panel"
          aria-labelledby="bookings-title"
          aria-busy={totalsPending || isRecaudoFetching || undefined}
        >
          <div className="panel-heading">
            <h2 id="bookings-title">Reservas del periodo</h2>
            <span className="pill pill-muted">
              {totalsPending ? '…' : view.movements.length}
            </span>
          </div>

          {isRecaudoFetching && !totalsPending ? (
            <p className="filter-warning">Actualizando listado…</p>
          ) : null}

          {totalsPending ? (
            <div className="empty-state-inline">
              <p>Cargando reservas del periodo…</p>
            </div>
          ) : view.movements.length === 0 ? (
            <div className="empty-state-inline">
              <p>No hay reservas en el rango seleccionado.</p>
              <Link
                className="button button-ghost button-compact"
                to={`/panel/${establishmentId}/espacios`}
              >
                Volver a espacios
              </Link>
            </div>
          ) : (
            <div className="report-table-wrap">
              <table className="report-table">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Cancha</th>
                    <th scope="col">Horario</th>
                    <th scope="col">Cliente</th>
                    <th scope="col" className="report-money">
                      Valor
                    </th>
                    <th scope="col">Pago</th>
                    <th scope="col">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {view.movements.map((movement) => (
                    <tr
                      key={movement.bookingId}
                      className={
                        movement.status === 'cancelled'
                          ? 'report-row-cancelled'
                          : undefined
                      }
                    >
                      <td>{formatDay(movement.startsAt, view.timezone)}</td>
                      <td>{movement.espacio.name}</td>
                      <td>
                        {formatTime(movement.startsAt, view.timezone)} –{' '}
                        {formatTime(movement.endsAt, view.timezone)}
                      </td>
                      <td>
                        {movement.jugador.displayName?.trim() ||
                          'Cliente del establecimiento'}
                      </td>
                      <td className="report-money">
                        {formatMoney(movement.totalMinor, movement.currency)}
                      </td>
                      <td>
                        <span
                          className={`badge ${PAYMENT_BADGES[movement.paymentMethod]}`}
                        >
                          {PAYMENT_LABELS[movement.paymentMethod]}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${STATUS_BADGES[movement.status]}`}
                        >
                          {STATUS_LABELS[movement.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        <span>Panel del establecimiento · Recaudo</span>
        <Link className="text-link" to={`/panel/${establishmentId}/espacios`}>
          Espacios
        </Link>
      </footer>
    </div>
  );
}