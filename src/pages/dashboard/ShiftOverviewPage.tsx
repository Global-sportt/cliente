import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import { fetchShifts, shiftKeys, type Shift } from '../../api/shifts';
import { PANEL_ACCESS, SHIFT_VIEWS } from '../../auth/panelAccess';
import { usePermissions } from '../../auth/usePermissions';
import { ShiftCloseSummary } from '../../components/dashboard/ShiftCloseSummary';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { useVenueContext } from '../../dashboard/useVenueContext';
import { formatDayLabel, shiftDate } from '../../dashboard/venueTime';
import {
  latestClose, shiftPhase, shiftSchedule, sortShifts, SHIFT_PHASE_BADGE, SHIFT_PHASE_LABEL,
} from '../../operacion/shifts';

type View = keyof typeof SHIFT_VIEWS;
type ShiftList = { shifts: Shift[]; timeZone: string };

function reportSearch(shift: Shift) {
  return new URLSearchParams({ sede: shift.establishmentId, turno: shift.id });
}

function ShiftHistory({ shifts, timeZone }: ShiftList) {
  return (
    <div className="report-table-wrap">
      <table className="report-table">
        <caption className="visually-hidden">Turnos del más reciente al más antiguo</caption>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Horario</th>
            <th scope="col">Estado</th>
            <th scope="col">Reporte</th>
          </tr>
        </thead>
        <tbody>
          {shifts.map(shift => {
            const phase = shiftPhase(shift);
            const schedule = shiftSchedule(shift, timeZone);
            return (
              <tr key={shift.id}>
                <th scope="row">{formatDayLabel(shift.date)}</th>
                <td>{schedule}</td>
                <td><span className={`badge ${SHIFT_PHASE_BADGE[phase]}`}>{SHIFT_PHASE_LABEL[phase]}</span></td>
                <td>
                  <Link
                    to={{ pathname: SHIFT_VIEWS.reports.path, search: reportSearch(shift).toString() }}
                    aria-label={`Ver reporte del ${shift.date}, ${schedule}`}
                  >
                    Ver reporte
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ShiftReport({
  shifts,
  timeZone,
  summaryHold,
}: ShiftList & { summaryHold: string | null }) {
  const [params, setParams] = useSearchParams();
  const requested = params.get('turno');
  const selected = requested
    ? shifts.find(shift => shift.id === requested && shift.establishmentId === params.get('sede'))
    : shifts[0];
  return (
    <>
      <div className="movements-filters">
        <label className="filter-field">
          <span>Turno</span>
          <select
            value={selected?.id ?? ''}
            onChange={event => {
              const next = shifts.find(shift => shift.id === event.target.value);
              if (next) setParams(reportSearch(next));
            }}
          >
            {!selected && <option value="">Selecciona un turno</option>}
            {shifts.map(shift => (
              <option key={shift.id} value={shift.id}>
                {formatDayLabel(shift.date)} · {shiftSchedule(shift, timeZone)} · {SHIFT_PHASE_LABEL[shiftPhase(shift)]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {summaryHold ? (
        <p role="status">{summaryHold}</p>
      ) : selected ? (
        <ShiftSummary shift={selected} timeZone={timeZone} />
      ) : (
        <p role="status">El turno solicitado no está disponible en esta sede y período.</p>
      )}
    </>
  );
}

function ShiftSummary({ shift, timeZone }: { shift: Shift; timeZone: string }) {
  if (shift.status === 'open') {
    return <p className="dash-empty">El resumen de caja estará disponible cuando se cierre el turno.</p>;
  }
  const close = latestClose(shift);
  if (!close || close.reopenedAt) return <p role="status">No hay un cierre vigente para este turno.</p>;
  return (
    <>
      <div className="dash-report-stats">
        <article><strong>{close.bookingsCount}</strong><span>Reservas</span></article>
        <article><strong>{close.noShowCount}</strong><span>Inasistencias</span></article>
        <article><strong>{close.cancelledCount}</strong><span>Cancelaciones</span></article>
      </div>
      <ShiftCloseSummary close={close} timeZone={timeZone} />
    </>
  );
}

export function ShiftOverviewPage({ view }: { view: View }) {
  const { establishmentId, today, timeZone, detailError, detailPending } = useVenueContext();
  const access = usePermissions(establishmentId ?? undefined);
  const canRead = access.requirePermission(PANEL_ACCESS['/panel/operacion'].permission, { scope: 'tenant' });
  const from = today ? shiftDate(today, -29) : '';
  const query = useQuery({
    queryKey: shiftKeys.list(establishmentId ?? 'none', from, today ?? ''),
    queryFn: () => fetchShifts(establishmentId!, from, today!),
    enabled: Boolean(establishmentId && today && canRead && !access.error),
    retry: shouldRetry,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });
  const shifts = sortShifts((query.data ?? []).filter(shift => shift.establishmentId === establishmentId)).reverse();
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
    if (view === 'history') {
      return (
        <>
          <p role="status" hidden={!confirming}>
            {query.isPaused
              ? 'Sin conexión. El historial se actualizará al recuperar la sede.'
              : 'Revalidando los turnos de la sede…'}
          </p>
          <ShiftHistory shifts={shifts} timeZone={timeZone} />
        </>
      );
    }
    return (
      <ShiftReport
        shifts={shifts}
        timeZone={timeZone}
        summaryHold={confirming ? holdMessage : null}
      />
    );
  }

  return (
    <section className="dash-page shift-overview">
      <header className="dash-page-head">
        <div>
          <h2>{SHIFT_VIEWS[view].label}</h2>
          <p>Últimos 30 días en la hora local de la sede.</p>
        </div>
        <VenueSwitch />
      </header>
      <section className="dash-card">{content()}</section>
    </section>
  );
}
