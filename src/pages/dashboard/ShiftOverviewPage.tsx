import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import { fetchShifts, shiftKeys, type Shift } from '../../api/shifts';
import { PANEL_ACCESS } from '../../auth/panelAccess';
import { usePermissions } from '../../auth/usePermissions';
import { ShiftCloseSummary } from '../../components/dashboard/ShiftCloseSummary';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { useVenueContext } from '../../dashboard/useVenueContext';
import { formatDayLabel, shiftDate } from '../../dashboard/venueTime';
import {
  formatCashMinor, latestClose, liveCashDisplay, shiftPhase, shiftSchedule, sortShifts, SHIFT_PHASE_BADGE, SHIFT_PHASE_LABEL,
} from '../../operacion/shifts';

function reportSearch(shift: Shift) {
  return new URLSearchParams({ sede: shift.establishmentId, turno: shift.id });
}

function ShiftSummary({
  shift,
  timeZone,
  currency,
}: {
  shift: Shift;
  timeZone: string;
  currency: string;
}) {
  const close = latestClose(shift);
  const open = shift.status === 'open' || !close || Boolean(close.reopenedAt);
  // El cierre vigente congela su moneda; el turno abierto usa la de la sede.
  const openingCurrency = open ? currency : (close?.currency || currency);
  return (
    <>
      <p className="dash-empty">
        Caja inicial: {formatCashMinor(shift.openingCashMinor, openingCurrency)}
      </p>
      {open ? (
        <>
          <p className="dash-empty">
            {shift.status === 'open' || !close
              ? 'El resumen de caja estará disponible cuando se cierre el turno.'
              : 'No hay un cierre vigente para este turno.'}
          </p>
          {(shift.status === 'open' || !close) && (
            <div className="dash-report-stats">
              <article>
                <strong>
                  {formatCashMinor(liveCashDisplay(shift).expectedCashMinor, currency)}
                </strong>
                <span>Efectivo esperado</span>
              </article>
              <article>
                <strong>{formatCashMinor(liveCashDisplay(shift).profitMinor, currency)}</strong>
                <span>Ganancia</span>
              </article>
              <article>
                <strong>
                  {formatCashMinor(liveCashDisplay(shift).withdrawalsTotalMinor, currency)}
                </strong>
                <span>Retiros</span>
              </article>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="dash-report-stats">
            <article><strong>{close.bookingsCount}</strong><span>Reservas</span></article>
            <article><strong>{close.noShowCount}</strong><span>Inasistencias</span></article>
            <article><strong>{close.cancelledCount}</strong><span>Cancelaciones</span></article>
          </div>
          <ShiftCloseSummary close={close} timeZone={timeZone} />
        </>
      )}
    </>
  );
}

export function ShiftOverviewPage() {
  const { establishmentId, today, timeZone, detail, detailError, detailPending } = useVenueContext();
  const currency = detail?.currency ?? 'COP';
  const access = usePermissions(establishmentId ?? undefined);
  const canRead = access.requirePermission(PANEL_ACCESS['/panel/operacion'].permission, { scope: 'tenant' });
  const from = today ? shiftDate(today, -29) : '';
  const [params, setParams] = useSearchParams();
  const query = useQuery({
    queryKey: shiftKeys.list(establishmentId ?? 'none', from, today ?? ''),
    queryFn: () => fetchShifts(establishmentId!, from, today!),
    enabled: Boolean(establishmentId && today && canRead && !access.error),
    retry: shouldRetry,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
  const shifts = sortShifts((query.data ?? []).filter(shift => shift.establishmentId === establishmentId)).reverse();
  const requested = params.get('turno');
  const selected = requested
    ? shifts.find(shift => shift.id === requested && shift.establishmentId === params.get('sede')) ?? null
    : shifts[0] ?? null;
  const missingRequested = Boolean(requested) && !selected;
  const error = access.error ?? detailError ?? query.error;
  const confirming = Boolean(query.data) && (query.isFetching || query.isPaused);
  const holdMessage = query.isPaused
    ? 'Sin conexión. El cierre se mostrará cuando se confirme con la sede.'
    : 'Revalidando el cierre del turno…';

  function content() {
    if (!establishmentId) return <p role="status">Selecciona una sede para consultar sus turnos.</p>;
    if (error) return <p role="alert">{apiMessage(error)}</p>;
    if (access.isLoading || detailPending) return <p role="status">Cargando la sede…</p>;
    if (!canRead) return <p role="alert">No tienes permiso para consultar los turnos de esta sede.</p>;
    if (!timeZone) return <p role="alert">Falta la zona horaria de la sede.</p>;
    if (query.isPending) return <p role="status">Cargando turnos…</p>;
    if (!shifts.length) return <p className="dash-empty">No hay turnos en los últimos 30 días.</p>;
    return (
      <>
        <p role="status" hidden={!confirming}>{holdMessage}</p>
        <div className="report-table-wrap">
          <table className="report-table">
            <caption className="visually-hidden">Turnos del más reciente al más antiguo</caption>
            <thead>
              <tr>
                <th scope="col">Fecha</th>
                <th scope="col">Horario</th>
                <th scope="col">Estado</th>
                <th scope="col">Caja inicial</th>
                <th scope="col">Caja</th>
              </tr>
            </thead>
            <tbody>
              {shifts.map(shift => {
                const phase = shiftPhase(shift);
                const schedule = shiftSchedule(shift, timeZone);
                const current = selected?.id === shift.id;
                const historicalCurrency = latestClose(shift)?.currency ?? currency;
                return (
                  <tr key={shift.id} aria-current={current ? 'true' : undefined}>
                    <th scope="row">{formatDayLabel(shift.date)}</th>
                    <td>{schedule}</td>
                    <td><span className={`badge ${SHIFT_PHASE_BADGE[phase]}`}>{SHIFT_PHASE_LABEL[phase]}</span></td>
                    <td>{formatCashMinor(shift.openingCashMinor, historicalCurrency)}</td>
                    <td>
                      <button
                        type="button"
                        className="button button-ghost"
                        aria-pressed={current}
                        onClick={() => setParams(reportSearch(shift))}
                      >
                        Ver caja
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {confirming ? null : missingRequested ? (
          <p role="status">El turno solicitado no está disponible en esta sede y período.</p>
        ) : selected ? (
          <ShiftSummary shift={selected} timeZone={timeZone} currency={currency} />
        ) : null}
      </>
    );
  }

  return (
    <section className="dash-page shift-overview">
      <header className="dash-page-head">
        <div>
          <h2>Historial de turnos</h2>
          <p>Últimos 30 días en la hora local de la sede. Elige un turno para ver su caja.</p>
        </div>
        <VenueSwitch />
      </header>
      <section className="dash-card">{content()}</section>
    </section>
  );
}
