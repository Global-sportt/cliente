import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { BookingStatus, PaymentMethod } from '../api/bookings';
import type { PaymentLedgerEntry } from '../api/payments';
import { useMemberships } from '../auth/useMemberships';
import { Alert } from '../components/Alert';
import { AppHeader } from '../components/AppHeader';
import { FullPageLoader } from '../components/FullPageLoader';
import { useToast } from '../components/ToastProvider';
import { DownloadGlyph } from '../components/dashboard/content/ContentIcons';
import { PAYMENT_METHOD_LABEL, STATUS_LABEL } from '../dashboard/bookingView';
import {
  downloadRecaudoXlsx,
  type MovementRow,
  type RecaudoSummary,
} from '../dashboard/exportMovements';
import { fetchAllRecaudoMovements } from '../api/payments';
import { useEstablishmentRecaudo } from './useEstablishmentRecaudo';

const PAGE_SIZE = 12;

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

function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'sede'
  );
}

function ledgerMovementRows(
  movements: readonly PaymentLedgerEntry[],
  timeZone: string,
): MovementRow[] {
  const dateFormat = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const timeFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  return movements.map((movement) => {
    const startsAt = new Date(movement.startsAt);
    const endsAt = new Date(movement.endsAt);
    const time = timeFormat.format(startsAt);
    const endTime = timeFormat.format(endsAt);
    return {
      date: dateFormat.format(startsAt),
      time,
      endTime,
      schedule: `${time} – ${endTime}`,
      court: movement.espacio.name,
      client:
        movement.jugador.displayName?.trim() || 'Cliente del establecimiento',
      status: STATUS_LABEL[movement.status],
      payment: PAYMENT_METHOD_LABEL[movement.paymentMethod],
      statusCode: movement.status,
      paymentMethod: movement.paymentMethod,
      amount: Number(movement.totalMinor) / 100,
      currency: movement.currency,
      code: movement.publicCode,
    };
  });
}

function recaudoSummaryFromView(
  view: ReturnType<typeof useEstablishmentRecaudo>['view'],
): RecaudoSummary {
  const totals = view.totalsByPaymentMethod;
  return {
    total: Number(view.collectedMinor) / 100,
    revenueCount: view.collectedCount,
    cash: Number(totals.cash.totalMinor) / 100,
    cashCount: totals.cash.count,
    transfer: Number(totals.transfer.totalMinor) / 100,
    transferCount: totals.transfer.count,
    card: Number(totals.card.totalMinor) / 100,
    cardCount: totals.card.count,
    cancelled: Number(view.cancelledMinor) / 100,
    cancelledCount: view.cancelledCount,
  };
}

export function CollectionsPage() {
  const { establishmentId = '' } = useParams();
  const navigate = useNavigate();
  const access = useMemberships();
  const toast = useToast();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [page, setPage] = useState(1);
  const [cursorsByPage, setCursorsByPage] = useState<(string | null)[]>([null]);
  const [exporting, setExporting] = useState<'page' | 'range' | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');

  const listFilters = useMemo(
    () => ({
      paymentMethod: paymentFilter === 'all' ? undefined : paymentFilter,
      status: statusFilter === 'all' ? undefined : statusFilter,
    }),
    [paymentFilter, statusFilter],
  );

  const activeCursor = cursorsByPage[page - 1] ?? undefined;
  const recaudo = useEstablishmentRecaudo(establishmentId, range, listFilters, {
    limit: PAGE_SIZE,
    cursor: activeCursor,
  });
  const {
    view,
    from,
    to,
    periodQuery,
    rangeInvalid,
    establishmentQuery,
    recaudoQuery,
    isInitialPending,
    isRecaudoLoading,
    isRecaudoFetching,
    isRecaudoPlaceholder,
  } = recaudo;

  const activeMemberships = access.memberships.filter(
    (membership) => membership.status === 'active',
  );

  const totalsPending = isRecaudoLoading;
  const tableRows = totalsPending ? [] : view.movements;
  const hasMore = recaudoQuery.data?.hasMore ?? false;
  const rangeStart = tableRows.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = (page - 1) * PAGE_SIZE + tableRows.length;

  useEffect(() => {
    setPage(1);
    setCursorsByPage([null]);
  }, [from, to, establishmentId, paymentFilter, statusFilter]);

  useEffect(() => {
    const next = recaudoQuery.data?.nextCursor ?? null;
    if (!recaudoQuery.data?.hasMore || !next) return;
    setCursorsByPage((current) => {
      if (current[page] === next) return current;
      const copy = [...current];
      copy[page] = next;
      return copy;
    });
  }, [recaudoQuery.data, page]);

  async function exportExcel(mode: 'page' | 'range') {
    if (totalsPending || isRecaudoPlaceholder) return;
    setExporting(mode);
    try {
      const movements =
        mode === 'page'
          ? tableRows
          : await fetchAllRecaudoMovements(establishmentId, periodQuery);
      if (!movements.length) {
        toast.error({
          title: 'Sin movimientos',
          message: 'No hay reservas que exportar con los filtros actuales.',
        });
        return;
      }
      const rows = ledgerMovementRows(movements, view.timezone);
      const summary = recaudoSummaryFromView(view);
      const nombre = establishmentQuery.data?.name ?? 'sede';
      const suffix = mode === 'page' ? `pagina-${page}` : 'completo';
      await downloadRecaudoXlsx(
        rows,
        summary,
        `recaudo-${slugify(nombre)}-${view.periodFrom}-${view.periodTo}-${suffix}.xlsx`,
      );
      toast.success({
        title: 'Excel listo',
        message:
          mode === 'page'
            ? `Se exportaron ${rows.length} reservas de esta página.`
            : `Se exportaron ${rows.length} reservas del periodo filtrado.`,
      });
    } catch (error) {
      toast.error({
        title: 'No se pudo exportar',
        message: error instanceof Error ? error.message : 'Intenta de nuevo.',
      });
    } finally {
      setExporting(null);
    }
  }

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
              <strong>
                {totalsPending ? '…' : `${tableRows.length} reservas`}
              </strong>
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
            <label className="filter-field">
              <span>Pago</span>
              <select
                value={paymentFilter}
                onChange={(event) =>
                  setPaymentFilter(event.target.value as PaymentMethod | 'all')
                }
              >
                <option value="all">Todos</option>
                {Object.entries(PAYMENT_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Estado</span>
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as BookingStatus | 'all')
                }
              >
                <option value="all">Todos</option>
                {Object.entries(STATUS_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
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
            <div className="panel-heading-actions">
              <span className="pill pill-muted">
                {totalsPending ? '…' : `${rangeStart}–${rangeEnd}${hasMore ? '+' : ''}`}
              </span>
              <button
                type="button"
                className="button button-ghost button-compact"
                onClick={() => void exportExcel('page')}
                disabled={
                  totalsPending ||
                  isRecaudoPlaceholder ||
                  !tableRows.length ||
                  Boolean(exporting)
                }
              >
                <DownloadGlyph />
                {exporting === 'page' ? 'Generando…' : 'Excel (página)'}
              </button>
              <button
                type="button"
                className="button button-primary button-compact"
                onClick={() => void exportExcel('range')}
                disabled={
                  totalsPending ||
                  isRecaudoPlaceholder ||
                  Boolean(exporting)
                }
              >
                <DownloadGlyph />
                {exporting === 'range' ? 'Generando…' : 'Excel (todo el rango)'}
              </button>
            </div>
          </div>

          {isRecaudoFetching && !totalsPending ? (
            <p className="filter-warning">Actualizando listado…</p>
          ) : null}

          {totalsPending ? (
            <div className="empty-state-inline">
              <p>Cargando reservas del periodo…</p>
            </div>
          ) : tableRows.length === 0 ? (
            <div className="empty-state-inline">
              <p>No hay reservas con los filtros seleccionados.</p>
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
                  {tableRows.map((movement) => (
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

          {!totalsPending && tableRows.length > 0 && (
            <div className="report-pager">
              <span>
                Mostrando {rangeStart}–{rangeEnd}
                {hasMore ? '+' : ''}
              </span>
              <div className="report-pager-actions">
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => setPage(page - 1)}
                  disabled={page <= 1 || isRecaudoFetching}
                >
                  Anterior
                </button>
                <span>Página {page}</span>
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => setPage(page + 1)}
                  disabled={!hasMore || isRecaudoFetching}
                >
                  Siguiente
                </button>
              </div>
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