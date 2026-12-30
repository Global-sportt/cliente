import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import {
  creditKeys,
  fetchCredit,
  fetchCredits,
  fetchCreditsExport,
  fetchCustomerProfile,
} from '../../api/credits';
import { apiMessage } from '../../api/establishments';
import { usePermissions } from '../../auth/usePermissions';
import { useToast } from '../../components/ToastProvider';
import { CustomerDetailPanel } from '../../components/dashboard/CustomerDetailPanel';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import {
  CREDIT_STATUS_LABEL,
  EMPTY_CREDIT_FILTERS,
  creditDay,
  creditFiltersKey,
  hasActiveCreditFilters,
  isCreditRangeInvalid,
  isCreditRangeTooLong,
  normalizeCreditFilters,
  summarizeCredits,
  toCreditApiFilters,
  type CreditFilterForm,
} from '../../credits/creditModel';
import { creditErrorMessage } from '../../credits/creditErrors';
import { formatMinor } from '../../dashboard/model';
import { formatSchedule } from '../../dashboard/venueTime';
import { useVenueData } from '../../dashboard/useVenueData';
import { saveBlob } from '../../lib/downloadBlob';
import { digitsOnly, formatThousandsDotSeparated } from '../../lib/digits';

const PAGE_SIZE = 25;

/** Nombre acordado con la API: la descarga no cambia de nombre por filtro. */
function exportFileName(today: string): string {
  return `creditos-${today}.xlsx`;
}

/**
 * Cartera de créditos de clientes de la sede activa.
 *
 * Los filtros (cédula, rango de creación, estado) se combinan con AND y se
 * aplican juntos; limpiar vuelve al listado completo. La exportación recorre
 * todas las páginas del filtro vigente, no solo las filas visibles. El cierre
 * de un crédito vive en el detalle y solo aparece con saldo cero.
 */
export function CreditLedgerPage() {
  const data = useVenueData();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const toast = useToast();
  const establishmentId = data.establishmentId;
  const timeZone = data.timeZone ?? 'America/Bogota';
  const currency = data.currency;
  const canRead = permissions.requirePermission('credit:read', { scope: 'tenant' });
  const canManage = permissions.requirePermission('credit:manage', { scope: 'tenant' });

  const [form, setForm] = useState<CreditFilterForm>(EMPTY_CREDIT_FILTERS);
  const [applied, setApplied] = useState<CreditFilterForm>(EMPTY_CREDIT_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement | null>(null);

  const formInvalid = isCreditRangeInvalid(form) || isCreditRangeTooLong(form);
  const appliedInvalid = isCreditRangeInvalid(applied) || isCreditRangeTooLong(applied);
  const listReady = canRead && Boolean(establishmentId) && !appliedInvalid;

  const list = useInfiniteQuery({
    queryKey: creditKeys.list(establishmentId ?? 'none', creditFiltersKey(applied)),
    queryFn: ({ pageParam }) =>
      fetchCredits(establishmentId!, {
        ...toCreditApiFilters(applied),
        limit: PAGE_SIZE,
        cursor: pageParam ?? undefined,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => (lastPage.hasMore ? lastPage.nextCursor : undefined),
    enabled: listReady,
    retry: shouldRetry,
  });

  const rows = useMemo(
    () => list.data?.pages.flatMap((page) => page.items) ?? [],
    [list.data],
  );
  const summary = useMemo(() => summarizeCredits(rows), [rows]);

  const detail = useQuery({
    queryKey: creditKeys.detail(establishmentId ?? 'none', selectedId ?? 'none'),
    queryFn: () => fetchCredit(establishmentId!, selectedId!),
    enabled: Boolean(establishmentId && selectedId),
    retry: shouldRetry,
  });

  const customerId = detail.data?.customerId ?? '';
  const profile = useQuery({
    queryKey: creditKeys.customer(establishmentId ?? 'none', customerId || 'none'),
    queryFn: () => fetchCustomerProfile(establishmentId!, customerId),
    enabled: Boolean(establishmentId && customerId) && canRead,
    retry: shouldRetry,
  });

  useEffect(() => {
    if (!detail.data || !detailRef.current) return;
    detailRef.current.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [detail.data]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next = normalizeCreditFilters(form);
    if (isCreditRangeInvalid(next)) return;
    setForm(next);
    setApplied(next);
    setSelectedId(null);
    setExportError(null);
  }

  function clearFilters() {
    setForm(EMPTY_CREDIT_FILTERS);
    setApplied(EMPTY_CREDIT_FILTERS);
    setSelectedId(null);
    setExportError(null);
  }

  async function exportFiltered() {
    if (!establishmentId || exporting || appliedInvalid) return;
    setExporting(true);
    setExportError(null);
    try {
      // La API arma el XLSX con todas las filas del filtro; el portal solo lo guarda.
      const blob = await fetchCreditsExport(establishmentId, toCreditApiFilters(applied));
      saveBlob(blob, exportFileName(data.today ?? new Date().toISOString().slice(0, 10)));
      toast.success({
        title: 'Descarga lista',
        message: 'El XLSX incluye todos los créditos que cumplen los filtros aplicados.',
      });
    } catch (error) {
      setExportError(creditErrorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  if (!canRead) {
    return (
      <section className="dash-page credit-ledger-page">
        <header className="dash-page-head">
          <div>
            <h2>Créditos de clientes</h2>
            <p>Cartera de reservas a crédito de la sede activa.</p>
          </div>
          <VenueSwitch />
        </header>
        <p className="dash-empty" role="status">
          Tu grupo no tiene acceso a la cartera de créditos de esta sede.
        </p>
      </section>
    );
  }

  const filtersActive = hasActiveCreditFilters(applied);

  return (
    <section className="dash-page credit-ledger-page">
      <header className="dash-page-head">
        <div>
          <h2>Créditos de clientes</h2>
          <p>
            Reservas a crédito con su deudor, total, abonos y saldo. Solo se cierra un crédito
            cuando el saldo llega a cero.
          </p>
        </div>
        <VenueSwitch />
      </header>

      <section className="dash-card credit-filters" aria-labelledby="credit-filters-title">
        <div className="dash-card-head">
          <div>
            <h2 id="credit-filters-title">Filtros</h2>
            <p>Cédula, rango de creación y estado se combinan entre sí.</p>
          </div>
        </div>
        <form role="search" aria-label="Filtros de la cartera" onSubmit={applyFilters}>
          <div className="credit-filters-grid">
            <label className="filter-field">
              <span>Cédula del deudor</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="Ej. 1020304050"
                value={form.nationalId}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    nationalId: digitsOnly(event.target.value, 12),
                  }))
                }
              />
            </label>
            <label className="filter-field">
              <span>Creado desde</span>
              <input
                type="date"
                value={form.createdFrom}
                max={form.createdTo || undefined}
                onChange={(event) =>
                  setForm((current) => ({ ...current, createdFrom: event.target.value }))
                }
              />
            </label>
            <label className="filter-field">
              <span>Creado hasta</span>
              <input
                type="date"
                value={form.createdTo}
                min={form.createdFrom || undefined}
                onChange={(event) =>
                  setForm((current) => ({ ...current, createdTo: event.target.value }))
                }
              />
            </label>
            <label className="filter-field">
              <span>Estado</span>
              <select
                value={form.status}
                onChange={(event) =>
                  setForm((current) => ({
                    ...current,
                    status: event.target.value as CreditFilterForm['status'],
                  }))
                }
              >
                <option value="all">Todos</option>
                <option value="open">Abierto</option>
                <option value="closed">Cerrado</option>
              </select>
            </label>
          </div>
          {isCreditRangeInvalid(form) ? (
            <p className="filter-warning" role="alert">
              La fecha inicial no puede ser posterior a la final.
            </p>
          ) : null}
          {isCreditRangeTooLong(form) ? (
            <p className="filter-warning" role="alert">
              El rango de creación no puede superar 366 días.
            </p>
          ) : null}
          <div className="inline-actions credit-filter-actions">
            <button
              type="submit"
              className="button button-primary button-compact"
              disabled={formInvalid}
            >
              Aplicar filtros
            </button>
            <button
              type="button"
              className="button button-ghost button-compact"
              onClick={clearFilters}
              disabled={!filtersActive && !hasActiveCreditFilters(form)}
            >
              Limpiar
            </button>
          </div>
        </form>
      </section>

      <section
        className="credit-summary"
        aria-label="Resumen de los créditos cargados"
      >
        {!currency ? (
          data.detail.isError ? (
            <div role="alert">
              <p>No se pudo cargar la moneda de la sede.</p>
              <button
                type="button"
                className="button button-ghost button-compact"
                onClick={() => void data.detail.refetch()}
              >
                Reintentar moneda de la sede
              </button>
            </div>
          ) : (
            <p role="status">Cargando moneda de la sede…</p>
          )
        ) : (
          <>
            <div className="credit-summary-item">
              <span>Cartera</span>
              <strong>{formatMinor(summary.totalMinor, currency)}</strong>
            </div>
            <div className="credit-summary-item">
              <span>Abonado</span>
              <strong>{formatMinor(summary.paidMinor, currency)}</strong>
            </div>
            <div className="credit-summary-item credit-summary-balance">
              <span>Saldo pendiente</span>
              <strong>{formatMinor(summary.balanceMinor, currency)}</strong>
            </div>
            <div className="credit-summary-item">
              <span>Créditos</span>
              <strong>
                {summary.count} · {summary.openCount} abierto{summary.openCount === 1 ? '' : 's'}
              </strong>
            </div>
          </>
        )}
      </section>

      <div className="credit-toolbar">
        <p className="credit-toolbar-count" role="status">
          {list.isPending
            ? 'Cargando créditos…'
            : `${rows.length} crédito${rows.length === 1 ? '' : 's'}${
                filtersActive ? ' con los filtros aplicados' : ' en la sede'
              }${list.hasNextPage ? ' (hay más resultados)' : ''}`}
        </p>
        <button
          type="button"
          className="button button-ghost button-compact"
          onClick={() => void exportFiltered()}
          disabled={exporting || list.isPending || appliedInvalid}
          aria-busy={exporting || undefined}
        >
          {exporting ? 'Generando XLSX…' : 'Descargar XLSX del filtro'}
        </button>
      </div>

      {exportError ? (
        <p className="dash-form-error" role="alert">{exportError}</p>
      ) : null}

      {list.isError ? (
        <div className="dash-form-error" role="alert">
          <p>{apiMessage(list.error)}</p>
          <button
            type="button"
            className="button button-ghost button-compact"
            onClick={() => void list.refetch()}
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {appliedInvalid ? (
        <p className="dash-empty">Corrige el rango de fechas para consultar la cartera.</p>
      ) : null}

      {!appliedInvalid && list.isSuccess && rows.length === 0 ? (
        <p className="dash-empty dash-credits-empty">
          {filtersActive
            ? 'Ningún crédito coincide con los filtros. Prueba con otra cédula o rango.'
            : 'Todavía no hay créditos en esta sede. Se crean a partir de una reserva.'}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <div className="report-table-wrap credit-table-wrap">
          <table className="report-table credit-table">
            <caption className="visually-hidden">
              Créditos de la sede, del más reciente al más antiguo, con total, abonado y saldo.
            </caption>
            <thead>
              <tr>
                <th scope="col">Cédula</th>
                <th scope="col">Cliente</th>
                <th scope="col">Cancha</th>
                <th scope="col">Reserva</th>
                <th scope="col" className="report-money">Total</th>
                <th scope="col" className="report-money">Abonado</th>
                <th scope="col" className="report-money">Saldo</th>
                <th scope="col">Estado</th>
                <th scope="col">Creado</th>
                <th scope="col"><span className="visually-hidden">Detalle</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((credit) => {
                const when = formatSchedule(credit.startsAt, credit.endsAt, timeZone);
                const selected = credit.id === selectedId;
                return (
                  <tr key={credit.id} className={selected ? 'credit-row-selected' : undefined}>
                    <td className="credit-cell-doc">
                      {credit.debtorNationalId
                        ? formatThousandsDotSeparated(credit.debtorNationalId)
                        : 'Sin registrar'}
                    </td>
                    <td>{credit.customerName?.trim() || 'Sin nombre'}</td>
                    <td>{credit.spaceName}</td>
                    <td>
                      <span className="credit-when">{when.when}</span>
                      <span className="credit-schedule">{when.schedule}</span>
                    </td>
                    <td className="report-money">
                      {formatMinor(credit.totalMinor, credit.currency)}
                    </td>
                    <td className="report-money">
                      {formatMinor(credit.paidMinor, credit.currency)}
                    </td>
                    <td className="report-money">
                      {formatMinor(credit.balanceMinor, credit.currency)}
                    </td>
                    <td>
                      <span
                        className={`badge ${credit.status === 'closed' ? 'badge-muted' : 'badge-warn'}`}
                      >
                        {CREDIT_STATUS_LABEL[credit.status]}
                      </span>
                    </td>
                    <td>{creditDay(credit, timeZone)}</td>
                    <td className="credit-row-actions">
                      <button
                        type="button"
                        className="button button-ghost button-compact"
                        aria-pressed={selected}
                        aria-label={`Ver detalle del crédito de ${
                          credit.customerName?.trim() || credit.debtorNationalId || 'cliente'
                        }`}
                        onClick={() => setSelectedId(credit.id)}
                      >
                        Ver detalle
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {list.hasNextPage ? (
        <div className="report-pager">
          <span>{rows.length} crédito{rows.length === 1 ? '' : 's'} cargado{rows.length === 1 ? '' : 's'}</span>
          <div className="report-pager-actions">
            <button
              type="button"
              className="button button-ghost button-compact"
              onClick={() => void list.fetchNextPage()}
              disabled={list.isFetchingNextPage}
            >
              {list.isFetchingNextPage ? 'Cargando más…' : 'Cargar más'}
            </button>
          </div>
        </div>
      ) : null}

      <div ref={detailRef}>
        {selectedId && detail.isPending ? (
          <p className="dash-empty">Cargando el detalle del crédito…</p>
        ) : null}
        {selectedId && detail.isError ? (
          <div className="dash-form-error" role="alert">
            <p>{apiMessage(detail.error)}</p>
            <button
              type="button"
              className="button button-ghost button-compact"
              onClick={() => void detail.refetch()}
            >
              Reintentar
            </button>
          </div>
        ) : null}
        {detail.data && establishmentId ? (
          <CustomerDetailPanel
            establishmentId={establishmentId}
            credit={detail.data}
            timeZone={timeZone}
            profile={profile.data}
            profileLoading={profile.isPending && Boolean(customerId)}
            profileError={profile.error}
            canManage={canManage}
            onRetryProfile={() => void profile.refetch()}
            onClose={() => setSelectedId(null)}
          />
        ) : null}
      </div>
    </section>
  );
}
