import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  bookingKeys,
  fetchEstablishmentBookings,
  type Booking,
  type BookingStatus,
  type PaymentMethod,
} from '../api/bookings';
import { shouldRetry } from '../api/client';
import {
  customerKeys,
  fetchEstablishmentCustomers,
} from '../api/customers';
import {
  establishmentKeys,
  fetchEstablishment,
  fetchSpaces,
} from '../api/establishments';
import { useMemberships } from '../auth/useMemberships';
import { Alert } from '../components/Alert';
import { AppHeader } from '../components/AppHeader';
import { FullPageLoader } from '../components/FullPageLoader';
import { useToast } from '../components/ToastProvider';
import { DownloadGlyph } from '../components/dashboard/content/ContentIcons';
import {
  downloadRecaudoXlsx,
  movementRows,
  recaudoSummary,
} from '../dashboard/exportMovements';
import { paginate } from '../dashboard/pagination';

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

/** Estados que representan dinero efectivamente recaudado. */
const REVENUE_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'confirmed',
  'checked_in',
  'completed',
  'no_show',
]);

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

function localDateKey(instant: string, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date(instant));
    const pick = (type: string) =>
      parts.find((part) => part.type === type)?.value;
    const year = pick('year');
    const month = pick('month');
    const day = pick('day');
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Zona horaria no soportada: cae al día UTC.
  }
  return instant.slice(0, 10);
}

function todayInTimeZone(timeZone: string): string {
  return localDateKey(new Date().toISOString(), timeZone);
}

function monthStartInTimeZone(timeZone: string): string {
  return `${todayInTimeZone(timeZone).slice(0, 7)}-01`;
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

function sumByMethod(rows: Booking[]): Record<PaymentMethod, bigint> {
  const totals: Record<PaymentMethod, bigint> = {
    cash: 0n,
    transfer: 0n,
    card: 0n,
  };
  for (const booking of rows) {
    if (!REVENUE_STATUSES.has(booking.status)) continue;
    totals[booking.paymentMethod] += BigInt(booking.totalMinor);
  }
  return totals;
}

function sumMinor(rows: Booking[]): bigint {
  return rows.reduce((total, booking) => total + BigInt(booking.totalMinor), 0n);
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

export function CollectionsPage() {
  const { establishmentId = '' } = useParams();
  const navigate = useNavigate();
  const access = useMemberships();
  const toast = useToast();
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<BookingStatus | 'all'>('all');

  const establishmentQuery = useQuery({
    queryKey: establishmentKeys.detail(establishmentId),
    queryFn: () => fetchEstablishment(establishmentId),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });
  const spacesQuery = useQuery({
    queryKey: establishmentKeys.spaces(establishmentId),
    queryFn: () => fetchSpaces(establishmentId),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });
  const customersQuery = useQuery({
    queryKey: customerKeys.list(establishmentId),
    queryFn: () => fetchEstablishmentCustomers(establishmentId),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });
  const bookingsQuery = useQuery({
    queryKey: bookingKeys.list(establishmentId),
    queryFn: () => fetchEstablishmentBookings(establishmentId),
    enabled: Boolean(establishmentId),
    retry: shouldRetry,
  });

  const timeZone = establishmentQuery.data?.timezone ?? 'America/Bogota';
  const currency = establishmentQuery.data?.currency ?? 'COP';
  const from = range?.from ?? monthStartInTimeZone(timeZone);
  const to = range?.to ?? todayInTimeZone(timeZone);

  const spaceNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const space of spacesQuery.data ?? []) names.set(space.id, space.name);
    return names;
  }, [spacesQuery.data]);

  const customerNames = useMemo(() => {
    const names = new Map<string, string>();
    for (const customer of customersQuery.data ?? []) {
      names.set(customer.id, customer.displayName ?? customer.email);
    }
    return names;
  }, [customersQuery.data]);

  const filtered = useMemo(() => {
    const rows = bookingsQuery.data ?? [];
    return rows
      .filter((booking) => {
        const key = localDateKey(booking.startsAt, timeZone);
        return key >= from && key <= to;
      })
      .sort(
        (a, b) =>
          new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
      );
  }, [bookingsQuery.data, from, to, range, timeZone]);

  const visible = useMemo(
    () =>
      filtered.filter(
        (booking) =>
          (paymentFilter === 'all' || booking.paymentMethod === paymentFilter) &&
          (statusFilter === 'all' || booking.status === statusFilter),
      ),
    [filtered, paymentFilter, statusFilter],
  );

  const revenueRows = visible.filter((booking) =>
    REVENUE_STATUSES.has(booking.status),
  );
  const cancelledRows = visible.filter(
    (booking) => booking.status === 'cancelled',
  );
  const methodTotals = sumByMethod(visible);
  const totalMinor = sumMinor(revenueRows);
  const cancelledMinor = sumMinor(cancelledRows);
  const paged = paginate(visible, page, PAGE_SIZE);

  useEffect(() => {
    setPage(1);
  }, [from, to, establishmentId, paymentFilter, statusFilter]);

  async function exportExcel() {
    if (!visible.length) return;
    setExporting(true);
    try {
      const rows = movementRows(
        visible,
        spacesQuery.data ?? [],
        customersQuery.data ?? [],
        timeZone,
      );
      const summary = recaudoSummary(visible);
      const nombre = establishmentQuery.data?.name ?? 'sede';
      await downloadRecaudoXlsx(
        rows,
        summary,
        `recaudo-${slugify(nombre)}-${from}-${to}.xlsx`,
      );
      toast.success({
        title: 'Excel listo',
        message: `Se exportaron ${rows.length} reservas.`,
      });
    } catch (error) {
      toast.error({
        title: 'No se pudo exportar',
        message: error instanceof Error ? error.message : 'Intenta de nuevo.',
      });
    } finally {
      setExporting(false);
    }
  }

  const activeMemberships = access.memberships.filter(
    (membership) => membership.status === 'active',
  );

  if (
    establishmentQuery.isPending ||
    spacesQuery.isPending ||
    customersQuery.isPending ||
    bookingsQuery.isPending
  ) {
    return <FullPageLoader label="Cargando el recaudo…" />;
  }

  const error =
    establishmentQuery.error ??
    spacesQuery.error ??
    customersQuery.error ??
    bookingsQuery.error;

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
                void establishmentQuery.refetch();
                void spacesQuery.refetch();
                void customersQuery.refetch();
                void bookingsQuery.refetch();
              }}
            >
              Reintentar
            </button>
          </div>
        </main>
      </div>
    );
  }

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
              <strong>{visible.length} reservas</strong>
              <span>
                {from} a {to}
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
          {from > to && (
            <p className="filter-warning">
              La fecha inicial no puede ser posterior a la final.
            </p>
          )}
        </section>

        <section className="report-summary" aria-label="Totales por tipo de pago">
          <article className="report-card report-card-total">
            <p className="eyebrow">Total recaudado</p>
            <strong>{formatMoney(totalMinor, currency)}</strong>
            <span>{revenueRows.length} reservas que suman</span>
          </article>
          <article className="report-card">
            <p className="eyebrow">Efectivo</p>
            <strong>{formatMoney(methodTotals.cash, currency)}</strong>
            <span>
              {revenueRows.filter((b) => b.paymentMethod === 'cash').length}{' '}
              reservas
            </span>
          </article>
          <article className="report-card">
            <p className="eyebrow">Transferencia</p>
            <strong>{formatMoney(methodTotals.transfer, currency)}</strong>
            <span>
              {revenueRows.filter((b) => b.paymentMethod === 'transfer').length}{' '}
              reservas
            </span>
          </article>
          <article className="report-card">
            <p className="eyebrow">Tarjeta</p>
            <strong>{formatMoney(methodTotals.card, currency)}</strong>
            <span>
              {revenueRows.filter((b) => b.paymentMethod === 'card').length}{' '}
              reservas
            </span>
          </article>
          <article className="report-card report-card-muted">
            <p className="eyebrow">Canceladas</p>
            <strong>{formatMoney(cancelledMinor, currency)}</strong>
            <span>{cancelledRows.length} reservas no suman</span>
          </article>
        </section>

        <section className="panel" aria-labelledby="bookings-title">
          <div className="panel-heading">
            <h2 id="bookings-title">Reservas del periodo</h2>
            <div className="panel-heading-actions">
              <span className="pill pill-muted">{visible.length}</span>
              <button
                type="button"
                className="button button-primary button-compact"
                onClick={() => void exportExcel()}
                disabled={!filtered.length || exporting}
              >
                <DownloadGlyph />
                {exporting ? 'Generando…' : 'Exportar Excel'}
              </button>
            </div>
          </div>

          {visible.length === 0 ? (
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
                  {paged.items.map((booking) => (
                    <tr
                      key={booking.id}
                      className={
                        booking.status === 'cancelled'
                          ? 'report-row-cancelled'
                          : undefined
                      }
                    >
                      <td>{formatDay(booking.startsAt, timeZone)}</td>
                      <td>{spaceNames.get(booking.spaceId) ?? 'Cancha'}</td>
                      <td>
                        {formatTime(booking.startsAt, timeZone)} –{' '}
                        {formatTime(booking.endsAt, timeZone)}
                      </td>
                      <td>
                        {customerNames.get(booking.playerId) ??
                          'Cliente del establecimiento'}
                      </td>
                      <td className="report-money">
                        {formatMoney(booking.totalMinor, booking.currency)}
                      </td>
                      <td>
                        <span
                          className={`badge ${PAYMENT_BADGES[booking.paymentMethod]}`}
                        >
                          {PAYMENT_LABELS[booking.paymentMethod]}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`badge ${STATUS_BADGES[booking.status]}`}
                        >
                          {STATUS_LABELS[booking.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {visible.length > 0 && (
            <div className="report-pager">
              <span>
                {paged.from}–{paged.to} de {paged.total}
              </span>
              <div className="report-pager-actions">
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => setPage(paged.page - 1)}
                  disabled={paged.page <= 1}
                >
                  Anterior
                </button>
                <span>
                  Página {paged.page} de {paged.pageCount}
                </span>
                <button
                  type="button"
                  className="button button-ghost button-compact"
                  onClick={() => setPage(paged.page + 1)}
                  disabled={paged.page >= paged.pageCount}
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
