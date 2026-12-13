import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { shouldRetry } from '../api/client';
import type { BookingStatus, PaymentMethod } from '../api/bookings';
import {
  establishmentKeys,
  fetchAdminEstablishments,
} from '../api/establishments';
import {
  buildLoyalCustomers,
  fetchAllRecaudoMovements,
  movementDiscountMinor,
  movementOriginalMinor,
  type PaymentLedgerEntry,
} from '../api/payments';
import { useMemberships } from '../auth/useMemberships';
import { Alert } from '../components/Alert';
import { AppHeader } from '../components/AppHeader';
import { FullPageLoader } from '../components/FullPageLoader';
import { useToast } from '../components/ToastProvider';
import { ContentDialog } from '../components/dashboard/content/ContentDialog';
import {
  CloseGlyph,
  DownloadGlyph,
  EyeGlyph,
  UsersGlyph,
} from '../components/dashboard/content/ContentIcons';
import { useMasterAccess } from '../dashboard/useMasterAccess';
import { PAYMENT_METHOD_LABEL, STATUS_LABEL } from '../dashboard/bookingView';
import {
  downloadRecaudoXlsx,
  recaudoSummaryFromLedger,
  type MovementRow,
} from '../dashboard/exportMovements';
import {
  currentMonth,
  dateInTimeZone,
  formatMonthTitle,
  monthEnd,
} from '../dashboard/venueTime';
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

function formatLongDay(instant: string, timeZone: string): string {
  try {
    const label = new Intl.DateTimeFormat('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).format(new Date(instant));
    return label.charAt(0).toUpperCase() + label.slice(1);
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

interface VenueOption {
  id: string;
  name: string;
}

function useVenueOptions(): {
  options: VenueOption[];
  master: boolean;
  pending: boolean;
} {
  const access = useMemberships();
  const master = useMasterAccess();
  const adminQuery = useQuery({
    queryKey: establishmentKeys.adminList,
    queryFn: fetchAdminEstablishments,
    enabled: master.isMaster,
    retry: shouldRetry,
  });

  if (master.isMaster) {
    return {
      options: (adminQuery.data ?? []).map((venue) => ({
        id: venue.id,
        name: venue.name,
      })),
      master: true,
      pending: master.checking || adminQuery.isPending,
    };
  }

  return {
    options: access.memberships
      .filter((membership) => membership.status === 'active')
      .map((membership) => ({ id: membership.id, name: membership.name })),
    master: false,
    pending: access.isLoading,
  };
}

export function CollectionsPage() {
  const { establishmentId = '' } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const venues = useVenueOptions();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(1);
  const [cursorsByPage, setCursorsByPage] = useState<(string | null)[]>([null]);
  const [exporting, setExporting] = useState<'page' | 'range' | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [detail, setDetail] = useState<PaymentLedgerEntry | null>(null);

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

  const timeZone = establishmentQuery.data?.timezone ?? 'America/Bogota';
  const today = dateInTimeZone(timeZone);
  const currentMonthKey = currentMonth(today);
  const monthValue = month || (range ? '' : currentMonthKey);

  // Clientes fieles: se calcula con todos los movimientos del rango, no con la
  // página visible. Solo cuentan las reservas no canceladas y su valor final.
  const loyalQuery = useQuery({
    queryKey: ['payments', 'recaudo-all', establishmentId, from, to],
    queryFn: () => fetchAllRecaudoMovements(establishmentId, { from, to }),
    enabled: Boolean(establishmentId) && !rangeInvalid,
    retry: shouldRetry,
  });
  const loyalCustomers = useMemo(
    () => buildLoyalCustomers(loyalQuery.data ?? [], 10),
    [loyalQuery.data],
  );

  const totalsPending = isRecaudoLoading;
  const tableRows = totalsPending ? [] : view.movements;
  const hasMore = recaudoQuery.data?.hasMore ?? false;
  const rangeStart = tableRows.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = (page - 1) * PAGE_SIZE + tableRows.length;

  const venueOptions = useMemo(() => {
    const options = [...venues.options];
    const current = establishmentQuery.data;
    if (current && !options.some((option) => option.id === current.id)) {
      options.unshift({ id: current.id, name: current.name });
    }
    return options;
  }, [establishmentQuery.data, venues.options]);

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

  function applyMonth(nextMonth: string) {
    if (!nextMonth) {
      setMonth('');
      setRange(null);
      return;
    }
    const capped = nextMonth > currentMonthKey ? currentMonthKey : nextMonth;
    setMonth(capped);
    setRange({
      from: `${capped}-01`,
      to: capped === currentMonthKey ? today : monthEnd(capped),
    });
  }

  function setManualRange(next: { from: string; to: string }) {
    setMonth('');
    setRange(next);
  }

  async function exportExcel(mode: 'page' | 'range') {
    if (totalsPending || isRecaudoPlaceholder) return;
    setExporting(mode);
    try {
      // El rango completo ya lo trae «Clientes fieles»; se reutiliza para no
      // duplicar la descarga de todas las páginas del periodo.
      const movements =
        mode === 'page'
          ? tableRows
          : loyalQuery.data && !loyalQuery.isFetching
            ? loyalQuery.data
            : await fetchAllRecaudoMovements(establishmentId, periodQuery);
      if (!movements.length) {
        toast.error({
          title: 'Sin movimientos',
          message: 'No hay reservas que exportar con los filtros actuales.',
        });
        return;
      }
      const rows = ledgerMovementRows(movements, view.timezone);
      const summary = recaudoSummaryFromLedger(movements);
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
  const periodTitle =
    monthValue && monthValue === from.slice(0, 7)
      ? formatMonthTitle(`${monthValue}-01`)
      : `${view.periodFrom} a ${view.periodTo}`;

  return (
    <div className="app-shell">
      <AppHeader />
      <main className="app-main">
        <section className="dash-page recaudo-page">
          <header className="dash-page-head recaudo-head">
            <div>
              <p className="eyebrow">Panel del establecimiento</p>
              <h2>Recaudo</h2>
              <p>
                Resumen mensual y movimientos de{' '}
                {establishmentQuery.data?.name ?? 'la sede'}. Los valores
                cancelados no suman.
              </p>
            </div>
            <div className="recaudo-head-meta">
              <span className="pill pill-muted">
                {formatMonthTitle(`${from.slice(0, 7)}-01`)}
              </span>
              <span className="recaudo-head-period">
                {view.periodFrom} a {view.periodTo}
              </span>
              <span className="recaudo-head-count">
                {totalsPending ? '…' : `${view.collectedCount} reservas`}
              </span>
            </div>
          </header>

          <section className="dash-card report-filters" aria-labelledby="filters-title">
            <div className="dash-card-head">
              <h2 id="filters-title">Filtros</h2>
              {range && (
                <button
                  className="button button-ghost button-compact"
                  type="button"
                  onClick={() => {
                    setMonth('');
                    setRange(null);
                  }}
                >
                  Mes actual
                </button>
              )}
            </div>
            <div className="filter-grid">
              {venueOptions.length > 1 && (
                <label className="filter-field">
                  <span>{venues.master ? 'Local' : 'Establecimiento'}</span>
                  <select
                    value={establishmentId}
                    onChange={(event) =>
                      navigate(`/panel/${event.target.value}/recaudo`)
                    }
                  >
                    {venueOptions.map((venue) => (
                      <option key={venue.id} value={venue.id}>
                        {venue.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <label className="filter-field">
                <span>Mes</span>
                <input
                  type="month"
                  value={monthValue}
                  max={currentMonthKey}
                  onChange={(event) => applyMonth(event.target.value)}
                />
              </label>
              <label className="filter-field">
                <span>Desde</span>
                <input
                  type="date"
                  value={from}
                  max={to}
                  onChange={(event) => setManualRange({ from: event.target.value, to })}
                />
              </label>
              <label className="filter-field">
                <span>Hasta</span>
                <input
                  type="date"
                  value={to}
                  min={from}
                  onChange={(event) => setManualRange({ from, to: event.target.value })}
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

          <section className="dash-card" aria-labelledby="summary-title">
            <div className="dash-card-head">
              <h2 id="summary-title">Resumen del mes</h2>
              <span className="odash-muted">{periodTitle}</span>
            </div>
            <div
              className="report-summary"
              aria-label="Totales por tipo de pago"
              aria-busy={totalsPending || isRecaudoFetching || undefined}
            >
              <article className="report-card report-card-total">
                <p className="eyebrow">Total recaudado</p>
                <strong>
                  {totalsPending ? '—' : formatMoney(view.collectedMinor, currency)}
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
                  {totalsPending ? '—' : formatMoney(totals.cash.totalMinor, currency)}
                </strong>
                <span>{totalsPending ? '—' : `${totals.cash.count} reservas`}</span>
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
                  {totalsPending ? '—' : formatMoney(totals.card.totalMinor, currency)}
                </strong>
                <span>{totalsPending ? '—' : `${totals.card.count} reservas`}</span>
              </article>
              <article className="report-card report-card-muted">
                <p className="eyebrow">Canceladas</p>
                <strong>
                  {totalsPending ? '—' : formatMoney(view.cancelledMinor, currency)}
                </strong>
                <span>
                  {totalsPending
                    ? '—'
                    : `${view.cancelledCount} reservas no suman`}
                </span>
              </article>
            </div>
            {isRecaudoFetching && !totalsPending ? (
              <p className="filter-warning">Actualizando totales…</p>
            ) : null}
          </section>

          <section
            className="dash-card"
            aria-labelledby="bookings-title"
            aria-busy={totalsPending || isRecaudoFetching || undefined}
          >
            <div className="dash-card-head">
              <h2 id="bookings-title">Reservas del periodo</h2>
              <div className="panel-heading-actions">
                <span className="pill pill-muted">
                  {totalsPending
                    ? '…'
                    : `${rangeStart}–${rangeEnd}${hasMore ? '+' : ''}`}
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
                  disabled={totalsPending || isRecaudoPlaceholder || Boolean(exporting)}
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
                <table className="report-table recaudo-table">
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
                      <th scope="col" className="recaudo-detail-col">
                        Detalle
                      </th>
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
                          <span className={`badge ${STATUS_BADGES[movement.status]}`}>
                            {STATUS_LABELS[movement.status]}
                          </span>
                        </td>
                        <td className="recaudo-detail-col">
                          <button
                            type="button"
                            className="content-icon-btn"
                            aria-label={`Detalle de la reserva ${movement.publicCode}`}
                            title="Ver detalle"
                            onClick={() => setDetail(movement)}
                          >
                            <EyeGlyph />
                          </button>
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

          <section className="dash-card" aria-labelledby="loyal-title">
            <div className="dash-card-head">
              <h2 id="loyal-title">
                <UsersGlyph size={18} /> Clientes fieles
              </h2>
              <span className="odash-muted">{periodTitle}</span>
            </div>
            <p className="odash-muted recaudo-help">
              Por cantidad de reservas no canceladas y valor acumulado en el
              periodo.
            </p>

            {loyalQuery.isPending ? (
              <p className="inline-meta" role="status">
                Cargando clientes…
              </p>
            ) : loyalQuery.isError ? (
              <div className="empty-state-inline">
                <p>No pudimos cargar los clientes del periodo.</p>
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => void loyalQuery.refetch()}
                  disabled={loyalQuery.isFetching}
                >
                  Reintentar
                </button>
              </div>
            ) : loyalCustomers.length === 0 ? (
              <p className="inline-meta">
                Todavía no hay clientes con reservas no canceladas en el periodo.
              </p>
            ) : (
              <ol className="recaudo-loyal-list">
                {loyalCustomers.map((customer, index) => (
                  <li key={customer.playerId}>
                    <span className="recaudo-loyal-rank" aria-hidden="true">
                      {index + 1}
                    </span>
                    <strong>
                      {customer.displayName || 'Cliente del establecimiento'}
                    </strong>
                    <span>
                      {customer.bookingsCount}{' '}
                      {customer.bookingsCount === 1 ? 'reserva' : 'reservas'}
                    </span>
                    <em>{formatMoney(customer.totalMinor, currency)}</em>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </section>
      </main>

      <MovementDetailDialog
        movement={detail}
        timeZone={view.timezone}
        onClose={() => setDetail(null)}
      />

      <footer className="app-footer">
        <span>Panel del establecimiento · Recaudo</span>
        <Link className="text-link" to={`/panel/${establishmentId}/espacios`}>
          Espacios
        </Link>
      </footer>
    </div>
  );
}

function MovementDetailDialog({
  movement,
  timeZone,
  onClose,
}: {
  movement: PaymentLedgerEntry | null;
  timeZone: string;
  onClose: () => void;
}) {
  if (!movement) return null;
  const discount = movementDiscountMinor(movement);
  const original = movementOriginalMinor(movement);

  return (
    <ContentDialog open labelledBy="recaudo-detail-title" onClose={onClose}>
      <header className="content-detail-head">
        <div>
          <p className="eyebrow">Reserva {movement.publicCode}</p>
          <h2 id="recaudo-detail-title">Detalle del recaudo</h2>
        </div>
        <button
          type="button"
          className="content-icon-btn"
          aria-label="Cerrar detalle"
          onClick={onClose}
        >
          <CloseGlyph />
        </button>
      </header>
      <dl className="recaudo-detail-list">
        <div>
          <dt>Cancha</dt>
          <dd>{movement.espacio.name}</dd>
        </div>
        <div>
          <dt>Fecha</dt>
          <dd>{formatLongDay(movement.startsAt, timeZone)}</dd>
        </div>
        <div>
          <dt>Horario</dt>
          <dd>
            {formatTime(movement.startsAt, timeZone)} –{' '}
            {formatTime(movement.endsAt, timeZone)}
          </dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd>
            {movement.jugador.displayName?.trim() ||
              'Cliente del establecimiento'}
          </dd>
        </div>
        <div>
          <dt>Valor original</dt>
          <dd>{formatMoney(original, movement.currency)}</dd>
        </div>
        <div>
          <dt>Descuento</dt>
          <dd>{discount > 0n ? formatMoney(discount, movement.currency) : '—'}</dd>
        </div>
        <div>
          <dt>Valor final</dt>
          <dd>
            <strong>{formatMoney(movement.totalMinor, movement.currency)}</strong>
          </dd>
        </div>
        <div>
          <dt>Método de pago</dt>
          <dd>
            <span className={`badge ${PAYMENT_BADGES[movement.paymentMethod]}`}>
              {PAYMENT_LABELS[movement.paymentMethod]}
            </span>
          </dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>
            <span className={`badge ${STATUS_BADGES[movement.status]}`}>
              {STATUS_LABELS[movement.status]}
            </span>
          </dd>
        </div>
        {movement.cancelledAt && (
          <div>
            <dt>Cancelada</dt>
            <dd>{formatLongDay(movement.cancelledAt, timeZone)}</dd>
          </div>
        )}
      </dl>
      {discount === 0n && (
        <p className="recaudo-detail-note">
          La API no reporta descuentos en esta reserva: el valor original
          coincide con el final.
        </p>
      )}
    </ContentDialog>
  );
}

