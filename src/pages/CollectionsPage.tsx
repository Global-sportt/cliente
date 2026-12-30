import { currencyExponent } from '../lib/money';
import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { shouldRetry } from '../api/client';
import type { BookingStatus, PaymentMethod } from '../api/bookings';
import {
  establishmentKeys,
  fetchAdminEstablishments,
  fetchEstablishment,
} from '../api/establishments';
import {
  fetchMonthlyReport,
  monthlyReportKeys,
  type MonthlyReportBooking,
} from '../api/monthlyReport';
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
import { downloadRecaudoXlsx } from '../dashboard/exportMovements';
import {
  customerLabel,
  filterReportBookings,
  loyalCustomers,
  minorValue,
  recaudoSummaryFromReport,
  reportMovementRows,
} from '../dashboard/recaudoReport';
import { currentMonth, dateInTimeZone, formatMonthTitle } from '../dashboard/venueTime';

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
  const amount =
    Number(typeof minor === 'bigint' ? minor : minorValue(minor)) /
    10 ** currencyExponent(currency);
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

/**
 * La API entrega el día y la hora ya localizados a la zona de la sede (`date`,
 * `startTime`, `endTime`), así que aquí solo se les da formato.
 */
function formatDayLabel(date: string): string {
  try {
    return new Intl.DateTimeFormat('es-CO', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    }).format(new Date(`${date}T12:00:00.000Z`));
  } catch {
    return date;
  }
}

function formatLongDayLabel(date: string): string {
  try {
    const label = new Intl.DateTimeFormat('es-CO', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${date}T12:00:00.000Z`));
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return date;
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

interface VenueOption {
  id: string;
  name: string;
}

/**
 * Sedes del selector: las membresías activas del dueño y, para el Maestro, el
 * listado de plataforma (`GET /admin/establishments`), porque no tiene
 * membresía en cada sede.
 */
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
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<'page' | 'month' | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');
  const [detail, setDetail] = useState<MonthlyReportBooking | null>(null);

  const detailQuery = useQuery({
    queryKey: establishmentKeys.detail(establishmentId),
    queryFn: () => fetchEstablishment(establishmentId),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const timeZone = detailQuery.data?.timezone ?? 'America/Bogota';
  // Un mes futuro no es elegible: el selector nunca pasa del mes local actual.
  const currentMonthKey = currentMonth(dateInTimeZone(timeZone));
  const selectedMonth = month || currentMonthKey;

  /**
   * El resumen y la lista del mes los calcula el servidor
   * (`GET /establishments/:id/reports/monthly`): mismas cifras que la API,
   * descuentos incluidos. El portal no rearma totales desde el recaudo.
   */
  const reportQuery = useQuery({
    queryKey: monthlyReportKeys.monthly(establishmentId, selectedMonth),
    queryFn: () => fetchMonthlyReport(establishmentId, selectedMonth),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const report = reportQuery.data;
  const currency = report?.period.currency ?? detailQuery.data?.currency ?? 'COP';

  const filters = useMemo(
    () => ({
      paymentMethod: paymentFilter === 'all' ? undefined : paymentFilter,
      status: statusFilter === 'all' ? undefined : statusFilter,
    }),
    [paymentFilter, statusFilter],
  );

  const filtered = useMemo(
    () => filterReportBookings(report?.bookings ?? [], filters),
    [report?.bookings, filters],
  );

  const loyal = useMemo(
    // Solo las reservas de la moneda del informe entran en el acumulado.
    () => loyalCustomers(report?.bookings ?? [], currency, 10),
    [report?.bookings, currency],
  );

  useEffect(() => {
    setPage(1);
  }, [selectedMonth, establishmentId, paymentFilter, statusFilter]);

  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const hasMore = page * PAGE_SIZE < filtered.length;
  const rangeStart = pageRows.length ? (page - 1) * PAGE_SIZE + 1 : 0;
  const rangeEnd = (page - 1) * PAGE_SIZE + pageRows.length;

  const venueOptions = useMemo(() => {
    const options = [...venues.options];
    const current = detailQuery.data;
    if (current && !options.some((option) => option.id === current.id)) {
      options.unshift({ id: current.id, name: current.name });
    }
    return options;
  }, [detailQuery.data, venues.options]);

  async function exportExcel(mode: 'page' | 'month') {
    if (!report) return;
    setExporting(mode);
    try {
      const bookings = mode === 'page' ? pageRows : filtered;
      if (!bookings.length) {
        toast.error({
          title: 'Sin movimientos',
          message: 'No hay reservas que exportar con los filtros actuales.',
        });
        return;
      }
      const rows = reportMovementRows(bookings);
      const nombre = detailQuery.data?.name ?? 'sede';
      const suffix = mode === 'page' ? `pagina-${page}` : 'completo';
      await downloadRecaudoXlsx(
        rows,
        recaudoSummaryFromReport(report.summary, report.period.currency),
        `recaudo-${slugify(nombre)}-${report.period.from}-${report.period.to}-${suffix}.xlsx`,
        report.period.currency,
      );
      toast.success({
        title: 'Excel listo',
        message:
          mode === 'page'
            ? `Se exportaron ${rows.length} reservas de esta página.`
            : `Se exportaron ${rows.length} reservas del mes filtrado.`,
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

  if (detailQuery.isPending || reportQuery.isPending) {
    return <FullPageLoader label="Cargando el recaudo…" />;
  }

  const error = detailQuery.error ?? reportQuery.error;
  if (error) {
    return (
      <div className="app-shell">
        <AppHeader />
        <main className="app-main">
          <Alert error={error} />
          <div className="inline-actions">
            <button
              className="button button-ghost button-compact"
              type="button"
              onClick={() => {
                void detailQuery.refetch();
                void reportQuery.refetch();
              }}
            >
              Reintentar
            </button>
          </div>
        </main>
      </div>
    );
  }

  const summary = recaudoSummaryFromReport(report!.summary, report!.period.currency);
  const periodTitle = formatMonthTitle(`${report!.month}-01`);
  const isUpdating = reportQuery.isFetching && !reportQuery.isPending;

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
                Resumen mensual y movimientos de {detailQuery.data?.name ?? 'la sede'}. Los valores
                cancelados no suman.
              </p>
            </div>
            <div className="recaudo-head-meta">
              <span className="pill pill-muted">{periodTitle}</span>
              <span className="recaudo-head-period">
                {report!.period.from} a {report!.period.to}
              </span>
              <span className="recaudo-head-count">{summary.revenueCount} reservas</span>
            </div>
          </header>

          <section
            className="dash-card report-filters"
            aria-labelledby="filters-title"
          >
            <div className="dash-card-head">
              <h2 id="filters-title">Filtros</h2>
              {selectedMonth !== currentMonthKey && (
                <button
                  className="button button-ghost button-compact"
                  type="button"
                  onClick={() => setMonth('')}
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
                  value={selectedMonth}
                  max={currentMonthKey}
                  onChange={(event) =>
                    setMonth(
                      event.target.value > currentMonthKey
                        ? currentMonthKey
                        : event.target.value,
                    )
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
          </section>

          <section className="dash-card" aria-labelledby="summary-title">
            <div className="dash-card-head">
              <h2 id="summary-title">Resumen del mes</h2>
              <span className="odash-muted">{periodTitle}</span>
            </div>
            <div
              className="report-summary"
              aria-label="Totales por tipo de pago"
              aria-busy={isUpdating || undefined}
            >
              <article className="report-card report-card-total">
                <p className="eyebrow">Total recaudado</p>
                <strong>
                  {formatMoney(report!.summary.nonCancelled.amountMinor, currency)}
                </strong>
                <span>{summary.revenueCount} reservas que suman</span>
              </article>
              <article className="report-card">
                <p className="eyebrow">Efectivo</p>
                <strong>
                  {formatMoney(
                    report!.summary.nonCancelled.byPaymentMethod.cash.amountMinor,
                    currency,
                  )}
                </strong>
                <span>{summary.cashCount} reservas</span>
              </article>
              <article className="report-card">
                <p className="eyebrow">Transferencia</p>
                <strong>
                  {formatMoney(
                    report!.summary.nonCancelled.byPaymentMethod.transfer.amountMinor,
                    currency,
                  )}
                </strong>
                <span>{summary.transferCount} reservas</span>
              </article>
              <article className="report-card">
                <p className="eyebrow">Tarjeta</p>
                <strong>
                  {formatMoney(
                    report!.summary.nonCancelled.byPaymentMethod.card.amountMinor,
                    currency,
                  )}
                </strong>
                <span>{summary.cardCount} reservas</span>
              </article>
              <article className="report-card report-card-muted">
                <p className="eyebrow">Canceladas</p>
                <strong>
                  {formatMoney(report!.summary.cancelled.amountMinor, currency)}
                </strong>
                <span>{summary.cancelledCount} reservas no suman</span>
              </article>
            </div>
            {isUpdating ? <p className="filter-warning">Actualizando el resumen…</p> : null}
          </section>

          <section
            className="dash-card"
            aria-labelledby="bookings-title"
            aria-busy={isUpdating || undefined}
          >
            <div className="dash-card-head">
              <h2 id="bookings-title">Reservas del mes</h2>
              <div className="panel-heading-actions">
                <span className="pill pill-muted">
                  {rangeStart}–{rangeEnd}
                  {hasMore ? '+' : ''}
                </span>
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => void exportExcel('page')}
                  disabled={!pageRows.length || Boolean(exporting)}
                >
                  <DownloadGlyph />
                  {exporting === 'page' ? 'Generando…' : 'Excel (página)'}
                </button>
                <button
                  type="button"
                  className="button button-primary button-compact"
                  onClick={() => void exportExcel('month')}
                  disabled={Boolean(exporting)}
                >
                  <DownloadGlyph />
                  {exporting === 'month' ? 'Generando…' : 'Excel (todo el mes)'}
                </button>
              </div>
            </div>

            {isUpdating ? <p className="filter-warning">Actualizando listado…</p> : null}

            {pageRows.length === 0 ? (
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
                    {pageRows.map((booking) => (
                      <tr
                        key={booking.id}
                        className={
                          booking.status === 'cancelled'
                            ? 'report-row-cancelled'
                            : undefined
                        }
                      >
                        <td>{formatDayLabel(booking.date)}</td>
                        <td>{booking.space.name}</td>
                        <td>
                          {booking.startTime} – {booking.endTime}
                        </td>
                        <td>{customerLabel(booking.customer)}</td>
                        <td className="report-money">
                          {formatMoney(booking.finalMinor, booking.currency)}
                        </td>
                        <td>
                          <span
                            className={`badge ${PAYMENT_BADGES[booking.paymentMethod]}`}
                          >
                            {PAYMENT_LABELS[booking.paymentMethod]}
                          </span>
                        </td>
                        <td>
                          <span className={`badge ${STATUS_BADGES[booking.status]}`}>
                            {STATUS_LABELS[booking.status]}
                          </span>
                        </td>
                        <td className="recaudo-detail-col">
                          <button
                            type="button"
                            className="content-icon-btn"
                            aria-label={`Detalle de la reserva ${booking.publicCode}`}
                            title="Ver detalle"
                            onClick={() => setDetail(booking)}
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

            {filtered.length > PAGE_SIZE && (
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
                    disabled={page <= 1}
                  >
                    Anterior
                  </button>
                  <span>Página {page}</span>
                  <button
                    type="button"
                    className="button button-ghost button-compact"
                    onClick={() => setPage(page + 1)}
                    disabled={!hasMore}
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
              Por cantidad de reservas no canceladas y valor acumulado en el mes.
            </p>

            {loyal.length === 0 ? (
              <p className="inline-meta">
                Todavía no hay clientes con reservas no canceladas en el mes.
              </p>
            ) : (
              <ol className="recaudo-loyal-list">
                {loyal.map((customer, index) => (
                  <li key={customer.customerId}>
                    <span className="recaudo-loyal-rank" aria-hidden="true">
                      {index + 1}
                    </span>
                    <strong>{customerLabel(customer)}</strong>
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

      <MovementDetailDialog movement={detail} onClose={() => setDetail(null)} />

      <footer className="app-footer">
        <span>Panel del establecimiento · Recaudo</span>
        <Link className="text-link" to={`/panel/${establishmentId}/espacios`}>
          Volver a espacios
        </Link>
      </footer>
    </div>
  );
}

function MovementDetailDialog({
  movement,
  onClose,
}: {
  movement: MonthlyReportBooking | null;
  onClose: () => void;
}) {
  if (!movement) return null;
  const discount = minorValue(movement.discountMinor);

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
          <dd>{movement.space.name}</dd>
        </div>
        <div>
          <dt>Fecha</dt>
          <dd>{formatLongDayLabel(movement.date)}</dd>
        </div>
        <div>
          <dt>Horario</dt>
          <dd>
            {movement.startTime} – {movement.endTime}
          </dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd>{customerLabel(movement.customer)}</dd>
        </div>
        <div>
          <dt>Valor original</dt>
          <dd>{formatMoney(movement.originalMinor, movement.currency)}</dd>
        </div>
        <div>
          <dt>Descuento</dt>
          <dd>{discount > 0n ? formatMoney(discount, movement.currency) : '—'}</dd>
        </div>
        <div>
          <dt>Valor final</dt>
          <dd>
            <strong>{formatMoney(movement.finalMinor, movement.currency)}</strong>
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
