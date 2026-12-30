import { majorToMinor } from '../../lib/money';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchAllRecaudoMovements,
  paymentKeys,
} from '../../api/payments';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiMessage } from '../../api/establishments';
import {
  closeDay,
  reopenDay,
  type BookingStatus,
  type EstablishmentCustomer,
  type PaymentMethod,
} from '../../api/venue';
import { usePermissions } from '../../auth/usePermissions';
import { useToast } from '../../components/ToastProvider';
import { ContentDialog } from '../../components/dashboard/content/ContentDialog';
import { CloseGlyph, DownloadGlyph, EyeGlyph } from '../../components/dashboard/content/ContentIcons';
import {
  MvpSectionHeader,
  ReportRecaudoCue,
  ShiftCloseHero,
} from '../../components/dashboard/reports/ReportVisuals';
import { ReservationChart } from '../../components/dashboard/ReservationChart';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import {
  chartFromBookings,
  monthSummary,
  PAYMENT_METHOD_LABEL,
  personName,
  STATUS_LABEL,
} from '../../dashboard/bookingView';
import {
  downloadMovementsXlsx,
  filterMovements,
  movementRows,
  movementRowsFromLedger,
  type MovementRow,
} from '../../dashboard/exportMovements';
import { monthStart } from '../../dashboard/venueTime';
import { paginate } from '../../dashboard/pagination';
import { formatCount, formatMinor, type ChartRange, type ChartPoint } from '../../dashboard/model';
import { promoCodeUrlForClient } from '../../dashboard/promoCodeNavigation';
import { useVenueData } from '../../dashboard/useVenueData';
import {
  OPEN_SHIFTS_CONFLICT_COPY,
  canOverrideOpenShifts,
  isOpenShiftsConflict,
  openShiftsConflictTarget,
  type DayCloseTarget,
} from '../../lib/dayClose';

const EMPTY_SERIES: Record<ChartRange, ChartPoint[]> = { '7': [], '30': [], '90': [] };

export function ReportsPage() {
  const data = useVenueData();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const canViewRecaudo = permissions.requirePermission('report:read', { scope: 'tenant' });
  const queryClient = useQueryClient();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [movementsView, setMovementsView] = useState<string | null>(null);
  const [ledgerRequested, setLedgerRequested] = useState(false);
  const month = data.timeZone && data.today && data.bookings.data
    ? monthSummary(data.bookings.data, data.timeZone, data.today, data.currency)
    : null;
  const series = data.timeZone && data.today && data.bookings.data
    ? chartFromBookings(data.bookings.data, data.timeZone, data.today)
    : EMPTY_SERIES;
  const customers = data.customers.data ?? [];
  const closes = data.dayCloses.data ?? [];
  const todayClose = closes.find((item) => item.date === data.today);
  const closed = Boolean(todayClose && !todayClose.reopenedAt);
  const drillClose =
    movementsView && movementsView !== 'all'
      ? closes.find((close) => close.date === movementsView)
      : undefined;

  const mvpCustomers = useMemo(
    () =>
      [...customers]
        .sort(
          (left, right) =>
            right.bookingsCount - left.bookingsCount ||
            (left.displayName ?? left.email).localeCompare(
              right.displayName ?? right.email,
              'es',
            ),
        )
        .slice(0, 10),
    [customers],
  );

  const movementsPeriod = useMemo(() => {
    if (!data.today || !data.timeZone) return null;
    return { from: monthStart(data.today), to: data.today };
  }, [data.today, data.timeZone]);

  const ledgerMovementsQuery = useQuery({
    queryKey: paymentKeys.recaudo(data.establishmentId ?? 'none', {
      ...movementsPeriod,
      limit: 100,
    }),
    queryFn: () =>
      fetchAllRecaudoMovements(data.establishmentId!, movementsPeriod!),
    enabled: Boolean(
      data.establishmentId &&
        movementsPeriod &&
        canViewRecaudo &&
        ledgerRequested,
    ),
  });

  const movements = useMemo(() => {
    if (!data.timeZone) return [];
    if (canViewRecaudo) {
      if (ledgerMovementsQuery.data) {
        return movementRowsFromLedger(ledgerMovementsQuery.data, data.timeZone);
      }
      return [];
    }
    if (data.bookings.data) {
      return movementRows(data.bookings.data, data.courts, customers, data.timeZone);
    }
    return [];
  }, [
    canViewRecaudo,
    data.timeZone,
    ledgerMovementsQuery.data,
    data.bookings.data,
    data.courts,
    customers,
  ]);

  const ledgerMovementsBusy =
    canViewRecaudo && ledgerRequested && ledgerMovementsQuery.isPending;
  const ledgerMovementsError =
    canViewRecaudo && ledgerRequested && ledgerMovementsQuery.isError;

  const referencesReady =
    data.customers.isSuccess && !data.customers.isFetching && data.courtsStatus === 'ready';
  const exportReady = canViewRecaudo
    ? ledgerMovementsQuery.isSuccess && !ledgerMovementsQuery.isFetching
    : referencesReady && data.bookings.isSuccess && !data.bookings.isFetching;

  function requestLedgerMovements(): void {
    if (canViewRecaudo) setLedgerRequested(true);
  }

  const memberById = useMemo(
    () => new Map((data.memberships.data ?? []).map((member) => [member.userId, member])),
    [data.memberships.data],
  );

  function closedByLabel(userId: string): string {
    const member = memberById.get(userId);
    return member
      ? personName(member.user?.displayName, member.user?.email, 'Administrador')
      : 'Administrador';
  }

  async function exportRows(rows: readonly MovementRow[], suffix = '') {
    if (!rows.length) return;
    if (!canViewRecaudo && !exportReady) return;
    setExporting(true);
    try {
      await downloadMovementsXlsx(rows, `movimientos-${suffix || data.today || 'sede'}.xlsx`);
      toast.success({
        title: 'Excel listo',
        message: `Se descargaron ${rows.length} movimientos.`,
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

  async function exportLedgerMovements(suffix = '') {
    if (!data.establishmentId || !movementsPeriod || !data.timeZone) return;
    requestLedgerMovements();
    try {
      const ledger = await queryClient.fetchQuery({
        queryKey: paymentKeys.recaudo(data.establishmentId, {
          ...movementsPeriod,
          limit: 100,
        }),
        queryFn: () =>
          fetchAllRecaudoMovements(data.establishmentId!, movementsPeriod!),
      });
      const rows = movementRowsFromLedger(ledger, data.timeZone);
      await exportRows(rows, suffix);
    } catch (error) {
      toast.error({
        title: 'No se pudo exportar',
        message: error instanceof Error ? error.message : 'Intenta de nuevo.',
      });
    }
  }

  async function handleExportMovements(suffix = '') {
    if (canViewRecaudo) {
      await exportLedgerMovements(suffix);
      return;
    }
    await exportRows(movements, suffix);
  }

  /**
   * Sede y fecha del cierre. La mutación las recibe como variables para que el
   * aviso de conflicto y el override se refieran siempre a la sede y la fecha
   * que produjeron el 409, no a las que la pantalla muestra después.
   */
  const dayAction = useMutation({
    mutationFn: (target: DayCloseTarget) =>
      closed
        ? reopenDay(target.establishmentId, target.date)
        : closeDay(target.establishmentId, target.date),
    onSuccess: async (_result, target) => {
      // El cierre dejó de estar pendiente: la confirmación del 409 anterior y
      // su error ya no describen la jornada.
      overrideClose.reset();
      await queryClient.invalidateQueries({
        queryKey: ['day-closes', target.establishmentId],
      });
    },
  });

  /**
   * Override explícito del dueño: el cierre normal nunca manda
   * `overrideOpenShifts`, así que la API responde 409 si hay turnos abiertos y
   * es el dueño quien decide cerrar igual.
   */
  const overrideClose = useMutation({
    mutationFn: (target: DayCloseTarget) =>
      closeDay(target.establishmentId, target.date, { overrideOpenShifts: true }),
    onSuccess: async (_result, target) => {
      // Cerrar de todos modos resuelve el conflicto: se limpia el 409 que abrió
      // la confirmación para no volver a ofrecerla sobre un día ya cerrado.
      dayAction.reset();
      await queryClient.invalidateQueries({
        queryKey: ['day-closes', target.establishmentId],
      });
    },
  });

  /** Un cierre a la vez: normal y override no pueden viajar en paralelo. */
  const closingDay = dayAction.isPending || overrideClose.isPending;

  const currentTarget: DayCloseTarget | null =
    data.establishmentId && data.today
      ? { establishmentId: data.establishmentId, date: data.today }
      : null;
  /**
   * El conflicto pertenece a la petición que falló. Si el dueño cambió de sede
   * o de día, el aviso deja de mostrarse en vez de cerrar otra jornada.
   */
  const conflictTarget = openShiftsConflictTarget(
    dayAction.error,
    dayAction.variables,
    currentTarget,
  );
  const openShiftsConflict = conflictTarget !== null;
  const mayOverride = canOverrideOpenShifts({
    hasUpdatePermission: permissions.requirePermission('establishment:update', {
      scope: 'tenant',
    }),
  });

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Reportes</h2>
          <p>
            Los ingresos suman reservas confirmadas, en cancha, completadas y no asistió. El cierre del día es otra
            operación.
          </p>
          {data.establishmentId && canViewRecaudo ? (
            <ReportRecaudoCue establishmentId={data.establishmentId} />
          ) : null}
        </div>
        <VenueSwitch />
      </header>
      <div className="dash-report-stats">
        <article>
          <strong>{figure(data.establishmentId, data.bookings.isPending || !month, data.bookings.isError, month ? formatCount(month.reservations) : '0')}</strong>
          <span>Reservas este mes</span>
        </article>
        <article>
          <strong>
            {figure(
              data.establishmentId,
              data.bookings.isPending || !month,
              data.bookings.isError,
              month
                ? formatMinor(month.income, data.currency ?? 'COP')
                : formatMinor(0, data.currency ?? 'COP'),
            )}
          </strong>
          <span>Ingresos del mes</span>
        </article>
        <article>
          <strong>
            {figure(
              data.establishmentId,
              data.customers.isPending,
              data.customers.isError,
              customers.length >= 100 ? '100+' : formatCount(customers.length),
            )}
          </strong>
          <span>Clientes con reservas</span>
        </article>
      </div>
      {data.bookings.isError && <p className="dash-empty">{apiMessage(data.bookings.error)}</p>}
      <ReservationChart
        series={series}
        pending={Boolean(data.establishmentId) && (data.bookings.isPending || data.detail.isPending)}
        error={data.bookings.isError ? apiMessage(data.bookings.error) : null}
      />
      <section className="dash-card dash-export" aria-labelledby="export-title">
        <div>
          <h2 id="export-title">Movimientos</h2>
          <p>Descarga las reservas con fecha, cancha, cliente, estado y valor en un archivo Excel.</p>
        </div>
        {ledgerMovementsBusy && (
          <p className="dash-empty" role="status">
            Cargando movimientos del recaudo…
          </p>
        )}
        {ledgerMovementsError && movementsView === null && (
          <div className="dash-empty">
            <p>{apiMessage(ledgerMovementsQuery.error)}</p>
            <button
              type="button"
              className="button button-ghost"
              onClick={() => void ledgerMovementsQuery.refetch()}
            >
              Reintentar
            </button>
          </div>
        )}
        <div className="dash-export-actions">
          <button
            type="button"
            className="button button-ghost"
            onClick={() => {
              requestLedgerMovements();
              setMovementsView('all');
            }}
            disabled={
              canViewRecaudo
                ? ledgerMovementsBusy
                : !movements.length
            }
          >
            Ver en pantalla
          </button>
          <button
            type="button"
            className="button button-primary"
            onClick={() => void handleExportMovements()}
            disabled={
              exporting ||
              (canViewRecaudo
                ? ledgerMovementsBusy
                : !movements.length || !exportReady)
            }
          >
            <DownloadGlyph />
            {exporting ? 'Generando…' : 'Exportar Excel'}
          </button>
        </div>
      </section>
      <section className="dash-card dash-closes" aria-labelledby="closes-title">
        <ShiftCloseHero
          today={data.today}
          closed={closed}
          pending={closingDay}
          disabled={!data.today || !data.establishmentId || data.dayCloses.isError}
          onToggle={() => {
            if (closingDay) return;
            if (currentTarget) dayAction.mutate(currentTarget);
          }}
        />
        {data.dayCloses.isPending && data.establishmentId && (
          <p className="dash-empty">Cargando cierres…</p>
        )}
        {data.dayCloses.isError && <p className="dash-empty">{apiMessage(data.dayCloses.error)}</p>}
        {dayAction.isError && !isOpenShiftsConflict(dayAction.error) && (
          <p className="dash-form-error">{apiMessage(dayAction.error)}</p>
        )}
        {openShiftsConflict && (
          <div className="dash-close-override" role="status">
            <p>{OPEN_SHIFTS_CONFLICT_COPY}</p>
            {mayOverride ? (
              <button
                type="button"
                className="button button-primary"
                disabled={closingDay}
                onClick={() => {
                  if (closingDay) return;
                  if (conflictTarget) overrideClose.mutate(conflictTarget);
                }}
              >
                {overrideClose.isPending
                  ? 'Cerrando el día…'
                  : 'Cerrar el día con turnos abiertos'}
              </button>
            ) : (
              <p className="dash-empty">
                Solo el dueño de la sede puede cerrar el día con turnos abiertos.
              </p>
            )}
          </div>
        )}
        {overrideClose.isError && (
          <p className="dash-form-error">{apiMessage(overrideClose.error)}</p>
        )}
        {data.dayCloses.isSuccess && closes.length === 0 && (
          <p className="dash-empty">Este mes todavía no tiene días cerrados.</p>
        )}
        {closes.length > 0 && (
          <ul className="dash-close-list">
            {closes.map((item) => (
              <li key={item.id}>
                <span className="dash-close-date">
                  <strong>{item.date}</strong>
                  <small>{closedByLabel(item.closedByUserId)}</small>
                </span>
                <span>{formatMinor(item.totalMinor, item.currency)}</span>
                {/* Turnos agregados por la API en el cierre: se muestran tal
                    como llegan (total, ajustes y abiertos), sin recalcular. */}
                <span className="dash-close-shifts">
                  {Number(item.shiftsCount ?? 0)} turno
                  {Number(item.shiftsCount ?? 0) === 1 ? '' : 's'} ·{' '}
                  {formatMinor(item.shiftsTotalMinor ?? '0', item.currency)} · ajustes{' '}
                  {formatMinor(item.shiftAdjustmentsMinor ?? '0', item.currency)}
                  {Number(item.openShiftsCount ?? 0) > 0
                    ? ` · ${Number(item.openShiftsCount)} abierto${
                        Number(item.openShiftsCount) === 1 ? '' : 's'
                      }`
                    : ''}
                </span>
                <div className="dash-close-actions">
                  <em>{item.reopenedAt ? 'Reabierto' : 'Cerrado'}</em>
                  <button
                    type="button"
                    className="content-icon-btn"
                    aria-label={`Ver movimientos del ${item.date}`}
                    title="Ver movimientos"
                    onClick={() => {
                      requestLedgerMovements();
                      setMovementsView(item.date);
                    }}
                  >
                    <EyeGlyph />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="dash-card dash-mvp-card" aria-labelledby="customers-title">
        <MvpSectionHeader />
        <p>
          Los 10 clientes con más reservas de la sede. Usa{' '}
          <Link to="/panel/codigos">códigos promocionales</Link> y compártelos con ellos.
        </p>
        {data.customers.isPending && data.establishmentId && (
          <p className="dash-empty">Cargando clientes…</p>
        )}
        {data.customers.isError && <p className="dash-empty">{apiMessage(data.customers.error)}</p>}
        {data.customers.isSuccess && customers.length === 0 && (
          <p className="dash-empty">Todavía no hay clientes con reservas.</p>
        )}
        {mvpCustomers.length > 0 && (
          <ul className="dash-close-list dash-mvp-list">
            {mvpCustomers.map((customer, index) => (
              <li key={customer.id}>
                <span className="dash-mvp-rank" aria-hidden="true">
                  {index + 1}
                </span>
                <strong>{customer.displayName?.trim() || customer.email}</strong>
                <span>{customer.email}</span>
                <em>{formatCount(customer.bookingsCount)} reservas</em>
                <Link
                  className="button button-ghost button-compact"
                  to={promoCodeUrlForClient(customer.id)}
                  state={{ assignClient: assignClientFromCustomer(customer) }}
                >
                  Regalar código
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MovementsDialog
        open={movementsView !== null}
        rows={movements}
        currency={data.currency ?? 'COP'}
        closeCurrency={drillClose?.currency}
        initialDate={movementsView && movementsView !== 'all' ? movementsView : ''}
        closeTotalMinor={drillClose?.totalMinor ?? null}
        referencesReady={
          canViewRecaudo ? !ledgerMovementsBusy && exportReady : exportReady
        }
        error={ledgerMovementsError ? apiMessage(ledgerMovementsQuery.error) : null}
        onRetry={() => void ledgerMovementsQuery.refetch()}
        exporting={exporting}
        onClose={() => setMovementsView(null)}
        onExport={(rows, date) => void exportRows(rows, date)}
      />
    </section>
  );
}

function MovementsDialog({
  open,
  rows,
  initialDate,
  closeTotalMinor,
  currency,
  closeCurrency,
  referencesReady,
  error,
  onRetry,
  exporting,
  onClose,
  onExport,
}: {
  open: boolean;
  rows: readonly MovementRow[];
  initialDate: string;
  closeTotalMinor: string | null;
  currency: string;
  closeCurrency?: string;
  referencesReady: boolean;
  error: string | null;
  onRetry: () => void;
  exporting: boolean;
  onClose: () => void;
  onExport: (rows: readonly MovementRow[], date: string) => void;
}) {
  const [date, setDate] = useState('');
  const [payment, setPayment] = useState<PaymentMethod | 'all'>('all');
  const [status, setStatus] = useState<BookingStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!open) return;
    setDate(initialDate);
    setPayment('all');
    setStatus('all');
    setPage(1);
  }, [open, initialDate]);

  const filtered = useMemo(
    () => filterMovements(rows, { date, payment, status }),
    [rows, date, payment, status],
  );
  const paged = paginate(filtered, page, 10);

  useEffect(() => {
    setPage(1);
  }, [date, payment, status]);

  const totalsByCurrency = useMemo(() => {
    const totals = new Map<string, number>();
    for (const row of filtered) {
      const amount = majorToMinor(row.amount, row.currency);
      totals.set(row.currency, (totals.get(row.currency) ?? 0) + amount);
    }
    return totals;
  }, [filtered]);
  const totalEntries = [...totalsByCurrency.entries()];
  const totalLabel =
    totalEntries.length === 0
      ? formatMinor(0, currency)
      : totalEntries.length === 1
        ? formatMinor(totalEntries[0]![1], totalEntries[0]![0])
        : totalEntries
            .map(
              ([rowCurrency, amount]) =>
                `${rowCurrency} ${formatMinor(amount, rowCurrency)}`,
            )
            .join(' · ');
  const frozenCurrency = closeCurrency ?? currency;
  const totalMinor = totalEntries.length === 1 ? totalEntries[0]![1] : null;
  const rowsUseCloseCurrency =
    totalEntries.length === 0 ||
    (totalEntries.length === 1 && totalEntries[0]![0] === frozenCurrency);
  const dialogTitle = date ? `Movimientos del ${date}` : 'Movimientos de la sede';
  const closeMismatch =
    closeTotalMinor !== null &&
    date === initialDate &&
    rowsUseCloseCurrency &&
    Number(closeTotalMinor) !== (totalMinor ?? 0);

  return (
    <ContentDialog open={open} labelledBy="movements-title" onClose={onClose}>
      <div className="content-detail">
        <header className="content-detail-head">
          <h2 id="movements-title">{dialogTitle}</h2>
          <button type="button" className="content-icon-btn" aria-label="Cerrar" onClick={onClose}>
            <CloseGlyph />
          </button>
        </header>
        <div className="movements-body">
          <div className="movements-filters">
            <label className="filter-field">
              <span>Fecha</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </label>
            <label className="filter-field">
              <span>Pago</span>
              <select
                value={payment}
                onChange={(event) => setPayment(event.target.value as PaymentMethod | 'all')}
              >
                <option value="all">Todos</option>
                {Object.entries(PAYMENT_METHOD_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="filter-field">
              <span>Estado</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as BookingStatus | 'all')}
              >
                <option value="all">Todos</option>
                {Object.entries(STATUS_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="movements-summary">
            <span>
              {filtered.length} movimientos · {paged.from}–{paged.to} visibles
            </span>
            <strong>{totalLabel}</strong>
          </div>
          {closeMismatch && (
            <p className="movements-warning" role="status">
              El cierre de ese día registró {formatMinor(closeTotalMinor, frozenCurrency)}; los movimientos
              con los filtros actuales suman {totalLabel}. La diferencia puede deberse a los filtros
              aplicados o a cambios posteriores al cierre, así que el archivo no es la foto del
              cierre.
            </p>
          )}
          {error && (
            <div className="dash-empty" role="alert">
              <p>{error}</p>
              <button type="button" className="button button-ghost" onClick={onRetry}>
                Reintentar
              </button>
            </div>
          )}
          {filtered.length === 0 ? (
            error ? null : (
              <p className="dash-empty">
                {!referencesReady
                  ? 'Cargando movimientos del recaudo…'
                  : 'No hay movimientos con esos filtros.'}
              </p>
            )
          ) : (
            <div className="content-table-wrap movements-table">
              <table className="content-table">
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Hora</th>
                    <th scope="col">Cancha</th>
                    <th scope="col">Cliente</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Pago</th>
                    <th scope="col">Valor</th>
                    <th scope="col">Código</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.items.map((row) => (
                    <tr key={row.code}>
                      <td>{row.date}</td>
                      <td>{row.time}</td>
                      <td>{row.court}</td>
                      <td>{row.client}</td>
                      <td>{row.status}</td>
                      <td>{row.payment}</td>
                      <td>
                        {formatMinor(majorToMinor(row.amount, row.currency), row.currency)}
                        {row.discount > 0 ? (
                          <small className="report-discount-note">
                            {' '}
                            antes{' '}
                            {formatMinor(majorToMinor(row.baseAmount, row.currency), row.currency)}
                          </small>
                        ) : null}
                      </td>
                      <td>{row.code}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {filtered.length > 0 && (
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
          <div className="content-actions">
            <button type="button" className="button button-ghost" onClick={onClose}>
              Cerrar
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => onExport(filtered, date)}
              disabled={!filtered.length || exporting || !referencesReady}
            >
              <DownloadGlyph />
              {exporting ? 'Generando…' : 'Exportar Excel'}
            </button>
          </div>
        </div>
      </div>
    </ContentDialog>
  );
}

function customerLabel(customer: EstablishmentCustomer): string {
  return customer.displayName?.trim() || customer.email;
}

function assignClientFromCustomer(customer: EstablishmentCustomer) {
  return {
    id: customer.id,
    name: customerLabel(customer),
    email: customer.email,
  };
}

function figure(establishmentId: string | null, pending: boolean, failed: boolean, value: string): string {
  if (!establishmentId) return '—';
  if (pending) return '…';
  if (failed) return '—';
  return value;
}
