import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { shouldRetry } from '../../api/client';
import { apiMessage } from '../../api/establishments';
import {
  closeShift,
  createShiftWithdrawal,
  fetchShifts,
  openShift,
  reassignShiftResponsible,
  reopenShift,
  shiftKeys,
  type CreateShiftInput,
} from '../../api/shifts';
import {
  fetchAgenda,
  venueKeys,
  type EstablishmentMembership,
} from '../../api/venue';
import { usePermissions } from '../../auth/usePermissions';
import { ConfirmDialog } from '../../components/dashboard/ConfirmDialog';
import { VenueSwitch } from '../../components/dashboard/VenueSwitch';
import { ShiftCloseSummary } from '../../components/dashboard/ShiftCloseSummary';
import { STATUS_LABEL, personName } from '../../dashboard/bookingView';
import { formatMinor } from '../../dashboard/model';
import { normalizeDayKey } from '../../dashboard/DayCloseNoticeRoute';
import { useVenueData } from '../../dashboard/useVenueData';
import { formatClock, monthStart } from '../../dashboard/venueTime';
import {
  buildShifts,
  cancelledShifts,
  filterShiftsByInterval,
  parseClock,
  summarizeShifts,
} from '../../operacion/day';
import {
  SHIFT_PHASE_BADGE,
  SHIFT_PHASE_LABEL,
  closeHistory,
  closeTotals,
  latestClose,
  liveCashDisplay,
  responsibleName,
  shiftPhase,
  shiftSchedule,
  pesosToMinor,
  shiftTimeError,
  shiftsForDate,
  sortShifts,
  withdrawalTaker,
} from '../../operacion/shifts';

/**
 * Panel del dueño para la operación diaria.
 *
 * - Turnos por sede (`/shifts`): abrir, cerrar, reabrir y reasignar responsable.
 *   La API y Cerbos deciden; aquí solo se muestra lo permitido y el 403/409 real.
 * - El cierre congela la foto de caja; el histórico nunca se reescribe.
 * - Las reservas del día salen de la agenda y se filtran por intervalo local.
 */
export function ShiftsPage() {
  const data = useVenueData();
  const permissions = usePermissions(data.establishmentId ?? undefined);
  const canReadShifts = permissions.requirePermission('shift:read', { scope: 'tenant' });
  const canOpen = permissions.requirePermission('shift:open', { scope: 'tenant' });
  const canClose = permissions.requirePermission('shift:close', { scope: 'tenant' });
  const canReopen = permissions.requirePermission('shift:reopen', { scope: 'tenant' });
  const canReassign = permissions.requirePermission('shift:reassign', {
    scope: 'tenant',
  });
  const canReadAgenda = permissions.requirePermission('booking:read', {
    scope: 'tenant',
  });
  const queryClient = useQueryClient();

  const establishmentId = data.establishmentId;
  const today = data.today;
  const timeZone = data.timeZone;

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [openStart, setOpenStart] = useState('08:00');
  const [openEnd, setOpenEnd] = useState('12:00');
  const [openResponsible, setOpenResponsible] = useState('');
  const [openCash, setOpenCash] = useState('');
  const [openError, setOpenError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'close' | 'reopen';
    shiftId: string;
  } | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closeCashError, setCloseCashError] = useState<string | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawName, setWithdrawName] = useState('');
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');

  const [searchParams] = useSearchParams();
  // Aviso de cierre (`/establecimientos/:id/cierres/:fecha`): se resalta el día
  // que trajo el enlace, sin cambiar el rango que se consulta.
  const focusDate = normalizeDayKey(searchParams.get('fecha') ?? undefined);
  const fromDate = today ? monthStart(today) : '';

  useEffect(() => {
    setOpenResponsible('');
    setOpenCash('');
    setOpenError(null);
    setSelectedShiftId('');
    setCountedCash('');
    setCloseCashError(null);
    setWithdrawAmount('');
    setWithdrawName('');
    setWithdrawError(null);
  }, [establishmentId, today]);

  const shiftsQuery = useQuery({
    queryKey: shiftKeys.list(establishmentId ?? 'none', fromDate, today ?? ''),
    queryFn: () => fetchShifts(establishmentId!, fromDate, today!),
    enabled: Boolean(establishmentId && fromDate && today && canReadShifts),
    retry: shouldRetry,
  });

  const agenda = useQuery({
    queryKey: venueKeys.agenda(establishmentId ?? 'none', today ?? ''),
    queryFn: () => fetchAgenda(establishmentId!, today!),
    enabled: Boolean(establishmentId && today && canReadAgenda),
    retry: shouldRetry,
  });

  const memberships: readonly EstablishmentMembership[] =
    data.memberships.data ?? [];
  const activeMembers = memberships.filter(
    (membership) => membership.status === 'active',
  );
  const allShifts = useMemo(
    () => sortShifts(shiftsQuery.data ?? []),
    [shiftsQuery.data],
  );
  const todayShifts = useMemo(
    () => (today ? shiftsForDate(allShifts, today) : []),
    [allShifts, today],
  );
  const history = useMemo(() => closeHistory(allShifts), [allShifts]);
  const openShifts = todayShifts.filter((shift) => shift.status === 'open');
  const agendaRows = useMemo(() => buildShifts(agenda.data), [agenda.data]);
  const summary = useMemo(() => summarizeShifts(agendaRows), [agendaRows]);
  const cancelled = useMemo(() => cancelledShifts(agendaRows), [agendaRows]);
  const visibleBookings = useMemo(
    () =>
      timeZone ? filterShiftsByInterval(agendaRows, { from, to }, timeZone) : [],
    [agendaRows, from, to, timeZone],
  );
  const intervalInvalid =
    from.trim() !== '' &&
    to.trim() !== '' &&
    parseClock(from) != null &&
    parseClock(to) != null &&
    parseClock(from)! > parseClock(to)!;

  const selectedShift =
    todayShifts.find((shift) => shift.id === selectedShiftId) ??
    todayShifts.find((shift) => shift.status === 'closed') ??
    todayShifts[0] ??
    null;
  const selectedClose = selectedShift ? latestClose(selectedShift) : null;
  const closedTotal = todayShifts.reduce((total, shift) => {
    const close = latestClose(shift);
    return close ? total + closeTotals(close).totalMinor : total;
  }, 0n);

  // La operación diaria y las consultas de turnos usan rangos distintos.
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: shiftKeys.venue(establishmentId ?? 'none') });

  const openMutation = useMutation({
    mutationFn: (input: CreateShiftInput) => openShift(establishmentId!, input),
    onSuccess: async () => {
      setOpenError(null);
      await invalidate();
    },
  });

  const closeMutation = useMutation({
    mutationFn: (input: { shiftId: string; countedCashMinor: number }) =>
      closeShift(establishmentId!, input.shiftId, {
        countedCashMinor: input.countedCashMinor,
      }),
    onSuccess: async () => {
      setConfirmAction(null);
      setCountedCash('');
      setCloseCashError(null);
      await invalidate();
    },
  });

  const withdrawMutation = useMutation({
    mutationFn: (input: { shiftId: string; amountMinor: number; withdrawnByName: string }) =>
      createShiftWithdrawal(establishmentId!, input.shiftId, {
        amountMinor: input.amountMinor,
        withdrawnByName: input.withdrawnByName,
      }),
    onSuccess: async () => {
      setWithdrawAmount('');
      setWithdrawName('');
      setWithdrawError(null);
      await invalidate();
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (shiftId: string) => reopenShift(establishmentId!, shiftId),
    onSuccess: async () => {
      setConfirmAction(null);
      await invalidate();
    },
  });

  const reassignMutation = useMutation({
    mutationFn: (input: { shiftId: string; responsibleUserId: string }) =>
      reassignShiftResponsible(
        establishmentId!,
        input.shiftId,
        input.responsibleUserId,
      ),
    onSuccess: async () => {
      await invalidate();
    },
  });

  const confirmShift = todayShifts.find(
    (shift) => shift.id === confirmAction?.shiftId,
  );
  const confirmMutation =
    confirmAction?.kind === 'reopen' ? reopenMutation : closeMutation;

  function submitOpen(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!today) return;
    const timeError = shiftTimeError(openStart, openEnd);
    if (timeError) {
      setOpenError(timeError);
      return;
    }
    if (!openResponsible) {
      setOpenError('Elige un responsable activo de la sede.');
      return;
    }
    const openingCashMinor = pesosToMinor(openCash);
    if (openingCashMinor == null) {
      setOpenError('La caja inicial debe ser un entero en pesos, sin centavos.');
      return;
    }
    setOpenError(null);
    openMutation.mutate({
      date: today,
      startTime: openStart,
      endTime: openEnd,
      responsibleUserId: openResponsible,
      openingCashMinor,
    });
  }

  return (
    <section className="dash-page">
      <header className="dash-page-head">
        <div>
          <h2>Operación del día</h2>
          <p>
            {today
              ? `Turnos del ${today}: abre la franja con su responsable, cierra para congelar la caja y reabre si hubo un error.`
              : 'Selecciona una sede para operar sus turnos.'}
          </p>
        </div>
        <VenueSwitch />
      </header>

      {!establishmentId && (
        <p className="dash-empty" role="status">
          No hay una sede seleccionada.
        </p>
      )}

      {establishmentId && !canReadShifts && (
        <p className="dash-empty" role="alert">
          Tu cuenta no tiene permiso para ver los turnos de esta sede.
        </p>
      )}

      {establishmentId && canReadShifts && (
        <>
          <div className="dash-report-stats">
            <article>
              <strong>{openShifts.length}</strong>
              <span>Turnos abiertos hoy</span>
            </article>
            <article>
              <strong>{summary.total}</strong>
              <span>Reservas en la agenda</span>
            </article>
            <article>
              <strong>{summary.cancelled}</strong>
              <span>Canceladas hoy</span>
            </article>
            <article>
              <strong>{formatMinor(closedTotal.toString())}</strong>
              <span>Cobrado en turnos cerrados</span>
            </article>
          </div>

          <section className="dash-card" aria-labelledby="turnos-title">
            <div className="dash-card-head">
              <h2 id="turnos-title">Turnos del día</h2>
            </div>

            {shiftsQuery.isPending && (
              <p className="dash-empty" role="status">
                Cargando turnos…
              </p>
            )}
            {shiftsQuery.isError && (
              <div className="dash-empty" role="alert">
                <p>{apiMessage(shiftsQuery.error)}</p>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => void shiftsQuery.refetch()}
                >
                  Reintentar
                </button>
              </div>
            )}
            {shiftsQuery.isSuccess && todayShifts.length === 0 && (
              <p className="dash-empty">
                Todavía no hay turnos abiertos hoy. Abre una franja para asignar
                responsable a las reservas que caigan dentro.
              </p>
            )}

            {reassignMutation.isError && (
              <p className="dash-form-error" role="alert">
                {apiMessage(reassignMutation.error)}
              </p>
            )}

            {todayShifts.length > 0 && (
              <div className="report-table-wrap">
                <table className="report-table">
                  <caption className="visually-hidden">
                    Turnos de hoy con su estado, responsable y caja del último
                    cierre
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Horario</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Responsable</th>
                      <th scope="col">Caja inicial</th>
                      <th scope="col">Último cierre</th>
                      <th scope="col">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {todayShifts.map((shift) => {
                      const phase = shiftPhase(shift);
                      const close = latestClose(shift);
                      const totals = close ? closeTotals(close) : null;
                      return (
                        <tr key={shift.id}>
                          <td>
                            {timeZone ? shiftSchedule(shift, timeZone) : shift.date}
                          </td>
                          <td>
                            <span className={`badge ${SHIFT_PHASE_BADGE[phase]}`}>
                              {SHIFT_PHASE_LABEL[phase]}
                            </span>
                          </td>
                          <td>
                            {shift.status === 'open' && canReassign ? (
                              <label className="filter-field">
                                <span className="visually-hidden">
                                  Responsable del turno{' '}
                                  {timeZone ? shiftSchedule(shift, timeZone) : ''}
                                </span>
                                <select
                                  value={shift.responsibleUserId}
                                  disabled={reassignMutation.isPending}
                                  onChange={(event) =>
                                    reassignMutation.mutate({
                                      shiftId: shift.id,
                                      responsibleUserId: event.target.value,
                                    })
                                  }
                                >
                                  {activeMembers.every(
                                    (membership) =>
                                      membership.userId !== shift.responsibleUserId,
                                  ) && (
                                    <option value={shift.responsibleUserId}>
                                      {responsibleName(
                                        shift.responsibleUserId,
                                        memberships,
                                      )}
                                    </option>
                                  )}
                                  {activeMembers.map((membership) => (
                                    <option
                                      key={membership.id}
                                      value={membership.userId}
                                    >
                                      {personName(
                                        membership.user?.displayName,
                                        membership.user?.email,
                                        'Miembro de la sede',
                                      )}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ) : (
                              responsibleName(shift.responsibleUserId, memberships)
                            )}
                          </td>
                          <td>{formatMinor(shift.openingCashMinor ?? '0')}</td>
                          <td>
                            {close && totals
                              ? `${formatMinor(totals.totalMinor.toString())} · ${
                                  close.bookingsCount
                                } reservas`
                              : 'Sin cierre'}
                          </td>
                          <td>
                            <div className="dash-close-actions">
                              {shift.status === 'open' && canClose && (
                                <button
                                  type="button"
                                  className="button button-primary"
                                  onClick={() => {
                                    closeMutation.reset();
                                    setCountedCash('');
                                    setCloseCashError(null);
                                    setConfirmAction({ kind: 'close', shiftId: shift.id });
                                  }}
                                  disabled={closeMutation.isPending}
                                >
                                  Cerrar turno
                                </button>
                              )}
                              {shift.status === 'closed' && canReopen && (
                                <button
                                  type="button"
                                  className="button button-ghost"
                                  onClick={() => {
                                    reopenMutation.reset();
                                    setConfirmAction({ kind: 'reopen', shiftId: shift.id });
                                  }}
                                  disabled={reopenMutation.isPending}
                                >
                                  Reabrir turno
                                </button>
                              )}
                              {shift.status === 'open' && !canClose && (
                                <span className="badge badge-muted">
                                  Cerrar requiere shift:close
                                </span>
                              )}
                              {shift.status === 'closed' && !canReopen && (
                                <span className="badge badge-muted">
                                  Reabrir es del dueño
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {!canOpen && (
              <p className="dash-empty">
                Abrir un turno requiere el permiso <code>shift:open</code>.
              </p>
            )}

            {canOpen && (
              <form className="dash-card" onSubmit={submitOpen} aria-labelledby="abrir-title">
                <div className="dash-card-head">
                  <h2 id="abrir-title">Abrir turno</h2>
                </div>
                <p>
                  Los turnos abiertos de la sede y de un mismo responsable no
                  pueden solaparse; la API responde 409 SHIFT_OVERLAP.
                </p>
                <div className="movements-filters">
                  <label className="filter-field">
                    <span>Inicio (hora de la sede)</span>
                    <input
                      type="time"
                      value={openStart}
                      onChange={(event) => setOpenStart(event.target.value)}
                    />
                  </label>
                  <label className="filter-field">
                    <span>Fin (hora de la sede)</span>
                    <input
                      type="time"
                      value={openEnd}
                      onChange={(event) => setOpenEnd(event.target.value)}
                    />
                  </label>
                  <label className="filter-field">
                    <span>Caja inicial (pesos)</span>
                    <input
                      inputMode="numeric"
                      value={openCash}
                      onChange={(event) => setOpenCash(event.target.value)}
                      placeholder="0"
                    />
                  </label>
                  <label className="filter-field">
                    <span>Responsable</span>
                    <select
                      value={openResponsible}
                      onChange={(event) => setOpenResponsible(event.target.value)}
                      disabled={activeMembers.length === 0}
                    >
                      <option value="">Elige un miembro activo</option>
                      {activeMembers.map((membership) => (
                        <option key={membership.id} value={membership.userId}>
                          {personName(
                            membership.user?.displayName,
                            membership.user?.email,
                            'Miembro de la sede',
                          )}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={openMutation.isPending || activeMembers.length === 0}
                  >
                    {openMutation.isPending ? 'Abriendo…' : 'Abrir turno'}
                  </button>
                </div>
                {activeMembers.length === 0 && (
                  <p className="dash-empty">
                    La sede no tiene miembros activos: el turno necesita un
                    responsable.
                  </p>
                )}
                {openError && (
                  <p className="dash-form-error" role="alert">
                    {openError}
                  </p>
                )}
                {openMutation.isError && (
                  <p className="dash-form-error" role="alert">
                    {apiMessage(openMutation.error)}
                  </p>
                )}
              </form>
            )}
          </section>

          <section className="dash-card" aria-labelledby="caja-title">
            <div className="dash-card-head">
              <h2 id="caja-title">Caja del turno cerrado</h2>
            </div>
            {todayShifts.length === 0 ? (
              <p className="dash-empty">
                Sin turnos hoy: los ingresos se congelan al cerrar un turno.
              </p>
            ) : (
              <div className="movements-filters">
                <label className="filter-field">
                  <span>Turno</span>
                  <select
                    value={selectedShift?.id ?? ''}
                    onChange={(event) => setSelectedShiftId(event.target.value)}
                  >
                    {todayShifts.map((shift) => (
                      <option key={shift.id} value={shift.id}>
                        {timeZone ? shiftSchedule(shift, timeZone) : shift.date} ·{' '}
                        {SHIFT_PHASE_LABEL[shiftPhase(shift)]}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {selectedShift && (
              <p className="dash-empty">
                Caja inicial: {formatMinor(selectedShift.openingCashMinor ?? '0')}
              </p>
            )}
            {selectedShift && !selectedClose && (
              <>
                <p className="dash-empty">
                  Este turno sigue abierto: los ingresos por medio de pago aparecen
                  cuando se cierre.
                </p>
                <div className="dash-report-stats">
                  <article>
                    <strong>{formatMinor(liveCashDisplay(selectedShift).expectedCashMinor)}</strong>
                    <span>Efectivo esperado</span>
                  </article>
                  <article>
                    <strong>{formatMinor(liveCashDisplay(selectedShift).profitMinor)}</strong>
                    <span>Ganancia</span>
                  </article>
                  <article>
                    <strong>{formatMinor(liveCashDisplay(selectedShift).withdrawalsTotalMinor)}</strong>
                    <span>Retiros</span>
                  </article>
                </div>
                {(selectedShift.withdrawals ?? []).length > 0 && (
                  <ul className="dash-close-list">
                    {(selectedShift.withdrawals ?? []).map((withdrawal) => (
                      <li key={withdrawal.id}>
                        <span>{formatMinor(withdrawal.amountMinor)}</span>
                        <span>{withdrawalTaker(withdrawal)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {canClose && selectedShift.status === 'open' && (
                  <form
                    className="movements-filters"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const amountMinor = pesosToMinor(withdrawAmount);
                      if (amountMinor == null || amountMinor < 1) {
                        setWithdrawError('El retiro debe ser un entero en pesos mayor que 0.');
                        return;
                      }
                      const name = withdrawName.trim();
                      if (name.length < 2) {
                        setWithdrawError('Indica quién retiró el dinero.');
                        return;
                      }
                      setWithdrawError(null);
                      withdrawMutation.mutate({
                        shiftId: selectedShift.id,
                        amountMinor,
                        withdrawnByName: name,
                      });
                    }}
                  >
                    <label className="filter-field">
                      <span>Retiro (pesos)</span>
                      <input
                        inputMode="numeric"
                        value={withdrawAmount}
                        onChange={(event) => setWithdrawAmount(event.target.value)}
                      />
                    </label>
                    <label className="filter-field">
                      <span>Quién retira</span>
                      <input
                        value={withdrawName}
                        onChange={(event) => setWithdrawName(event.target.value)}
                      />
                    </label>
                    <button
                      type="submit"
                      className="button button-ghost"
                      disabled={withdrawMutation.isPending}
                    >
                      {withdrawMutation.isPending ? 'Registrando…' : 'Registrar retiro'}
                    </button>
                    {withdrawError && (
                      <p className="dash-form-error" role="alert">
                        {withdrawError}
                      </p>
                    )}
                    {withdrawMutation.isError && (
                      <p className="dash-form-error" role="alert">
                        {apiMessage(withdrawMutation.error)}
                      </p>
                    )}
                  </form>
                )}
              </>
            )}
            {selectedClose && <ShiftCloseSummary close={selectedClose} timeZone={timeZone} />}
          </section>

          <section className="dash-card" aria-labelledby="reservas-title">
            <div className="dash-card-head">
              <h2 id="reservas-title">Reservas por intervalo</h2>
            </div>
            <div className="movements-filters">
              <label className="filter-field">
                <span>Desde (hora de la sede)</span>
                <input
                  type="time"
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                />
              </label>
              <label className="filter-field">
                <span>Hasta (hora de la sede)</span>
                <input
                  type="time"
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="button button-ghost"
                onClick={() => {
                  setFrom('');
                  setTo('');
                }}
                disabled={!from && !to}
              >
                Limpiar intervalo
              </button>
            </div>
            {intervalInvalid && (
              <p className="dash-form-error" role="alert">
                La hora «desde» debe ser anterior a la hora «hasta».
              </p>
            )}

            {!canReadAgenda && (
              <p className="dash-empty">
                Ver las reservas de la agenda requiere <code>booking:read</code>.
              </p>
            )}
            {canReadAgenda && agenda.isPending && (
              <p className="dash-empty" role="status">
                Cargando agenda…
              </p>
            )}
            {canReadAgenda && agenda.isError && (
              <div className="dash-empty" role="alert">
                <p>{apiMessage(agenda.error)}</p>
                <button
                  type="button"
                  className="button button-ghost"
                  onClick={() => void agenda.refetch()}
                >
                  Reintentar
                </button>
              </div>
            )}
            {canReadAgenda && agenda.isSuccess && agendaRows.length === 0 && (
              <p className="dash-empty">Hoy no hay reservas en la agenda.</p>
            )}
            {canReadAgenda &&
              agenda.isSuccess &&
              agendaRows.length > 0 &&
              visibleBookings.length === 0 && (
                <p className="dash-empty">
                  Ninguna reserva cae dentro del intervalo elegido.
                </p>
              )}

            {visibleBookings.length > 0 && timeZone && (
              <div className="report-table-wrap">
                <table className="report-table">
                  <caption className="visually-hidden">
                    Reservas del día dentro del intervalo con cancha, cliente y
                    estado
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Horario</th>
                      <th scope="col">Cancha</th>
                      <th scope="col">Cliente</th>
                      <th scope="col">Estado</th>
                      <th scope="col" className="report-money">
                        Valor
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleBookings.map((booking) => (
                      <tr
                        key={booking.id}
                        className={
                          booking.status === 'cancelled'
                            ? 'report-row-cancelled'
                            : undefined
                        }
                      >
                        <td>
                          {formatClock(booking.startsAt, timeZone)} –{' '}
                          {formatClock(booking.endsAt, timeZone)}
                        </td>
                        <td>{booking.spaceName}</td>
                        <td>{booking.playerName || 'Jugador'}</td>
                        <td>{STATUS_LABEL[booking.status]}</td>
                        <td className="report-money">
                          {formatMinor(booking.totalMinor)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="dash-card" aria-labelledby="canceladas-title">
            <div className="dash-card-head">
              <h2 id="canceladas-title">Canceladas del día</h2>
            </div>
            {cancelled.length === 0 ? (
              <p className="dash-empty">Hoy no hay reservas canceladas.</p>
            ) : (
              <ul className="dash-close-list">
                {cancelled.map((booking) => (
                  <li key={booking.id}>
                    <span className="dash-close-date">
                      <strong>{booking.publicCode}</strong>
                      <small>
                        {timeZone
                          ? `${formatClock(booking.startsAt, timeZone)} · ${
                              booking.spaceName
                            }`
                          : booking.spaceName}
                      </small>
                    </span>
                    <span>{booking.playerName || 'Jugador'}</span>
                    <span>{formatMinor(booking.totalMinor)}</span>
                    <em>Cancelada</em>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="dash-card" aria-labelledby="historico-title">
            <div className="dash-card-head">
              <h2 id="historico-title">Histórico de cierres</h2>
            </div>
            {shiftsQuery.isPending && (
              <p className="dash-empty" role="status">
                Cargando cierres…
              </p>
            )}
            {shiftsQuery.isError && (
              <p className="dash-empty" role="alert">
                {apiMessage(shiftsQuery.error)}
              </p>
            )}
            {shiftsQuery.isSuccess && history.length === 0 && (
              <p className="dash-empty">Todavía no hay turnos cerrados este mes.</p>
            )}
            {history.length > 0 && (
              <div className="report-table-wrap">
                <table className="report-table">
                  <caption className="visually-hidden">
                    Histórico de cierres del mes con su estado y total
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Fecha</th>
                      <th scope="col">Horario</th>
                      <th scope="col">Responsable</th>
                      <th scope="col">Reservas</th>
                      <th scope="col" className="report-money">
                        Total
                      </th>
                      <th scope="col">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map(({ shift, close }) => (
                      <tr
                        key={close.id}
                        className={focusDate === shift.date ? 'is-focused' : undefined}
                        aria-current={focusDate === shift.date ? 'true' : undefined}
                      >
                        <td>{shift.date}</td>
                        <td>
                          {timeZone ? shiftSchedule(shift, timeZone) : shift.date}
                        </td>
                        <td>
                          {responsibleName(close.responsibleUserId, memberships)}
                        </td>
                        <td>{close.bookingsCount}</td>
                        <td className="report-money">
                          {formatMinor(closeTotals(close).totalMinor.toString())}
                        </td>
                        <td>{close.reopenedAt ? 'Reabierto' : 'Cerrado'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.kind === 'reopen'
            ? 'Reabrir el turno'
            : 'Cerrar el turno'
        }
        description={
          confirmAction?.kind === 'reopen'
            ? 'El turno vuelve a estar abierto. La foto anterior se conserva marcada como reabierta y el próximo cierre creará una nueva.'
            : `Se congela la caja del turno${
                confirmShift && timeZone
                  ? ` ${shiftSchedule(confirmShift, timeZone)}`
                  : ''
              }: reservas, canceladas e ingresos por medio de pago. Las reservas posteriores no entran en esta foto.`
        }
        confirmLabel={
          confirmAction?.kind === 'reopen' ? 'Reabrir turno' : 'Cerrar turno'
        }
        tone={confirmAction?.kind === 'reopen' ? 'primary' : 'danger'}
        busy={confirmMutation.isPending}
        error={
          closeCashError ??
          (confirmMutation.isError ? apiMessage(confirmMutation.error) : null)
        }
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === 'close') {
            const countedCashMinor = pesosToMinor(countedCash);
            if (countedCashMinor == null) {
              setCloseCashError('El efectivo contado debe ser un entero en pesos, sin centavos.');
              return;
            }
            setCloseCashError(null);
            closeMutation.mutate({
              shiftId: confirmAction.shiftId,
              countedCashMinor,
            });
            return;
          }
          reopenMutation.mutate(confirmAction.shiftId);
        }}
        onClose={() => {
          if (!confirmMutation.isPending) {
            setConfirmAction(null);
            setCloseCashError(null);
          }
        }}
      >
        {confirmAction?.kind === 'close' && confirmShift && (
          <>
            <p className="dash-empty">
              Efectivo esperado:{' '}
              {formatMinor(liveCashDisplay(confirmShift).expectedCashMinor)}
              {' · '}
              Ganancia: {formatMinor(liveCashDisplay(confirmShift).profitMinor)}
            </p>
            <label className="filter-field">
              <span>Efectivo contado (pesos)</span>
              <input
                inputMode="numeric"
                value={countedCash}
                onChange={(event) => setCountedCash(event.target.value)}
              />
            </label>
          </>
        )}
      </ConfirmDialog>
    </section>
  );
}
