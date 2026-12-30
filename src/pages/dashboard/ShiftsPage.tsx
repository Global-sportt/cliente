import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, shouldRetry } from '../../api/client';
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
  cashCountFromPesos,
  closeHistory,
  closeTotals,
  formatCashMinor,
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
import {
  clearPendingWithdrawal,
  markPendingResolved,
  newWithdrawalKey,
  readPendingScopes,
  readPendingState,
  savePendingWithdrawal,
  type PendingScope,
  type PendingWithdrawal,
} from '../../operacion/shiftPending';

interface PendingScopeState {
  establishmentId: string | null;
  shiftId: string | null;
  status: 'unknown' | 'ready';
  items: PendingWithdrawal[];
}

interface StoredRecoveryState {
  establishmentId: string | null;
  status: 'unknown' | 'ready';
  scopes: PendingScope[];
}

interface PendingCleanupFailure {
  establishmentId: string;
  shiftId: string;
  key: string;
  item: PendingWithdrawal;
  outcome: 'confirmed' | 'rejected';
}

interface WithdrawMutationInput {
  establishmentId: string;
  shiftId: string;
  openingVersion: number;
  amountMinor: number;
  withdrawnByName: string;
  key: string;
}

function cleanupIdentity(item: PendingCleanupFailure): string {
  return [
    item.establishmentId,
    item.shiftId,
    item.key,
    item.outcome,
    item.item.openingVersion,
    item.item.amountMinor,
    item.item.withdrawnByName,
  ].join('\u0000');
}

function sameCleanupFailures(
  left: readonly PendingCleanupFailure[],
  right: readonly PendingCleanupFailure[],
): boolean {
  if (left.length !== right.length) return false;
  const leftIds = left.map(cleanupIdentity).sort((a, b) => a.localeCompare(b));
  const rightIds = right.map(cleanupIdentity).sort((a, b) => a.localeCompare(b));
  return leftIds.every((id, index) => id === rightIds[index]);
}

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
  const canManageCash = permissions.requirePermission('establishment:update', {
    scope: 'tenant',
  });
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
  const currency = data.currency ?? 'COP';

  const establishedId = establishmentId ?? null;
  const activeEstablishmentRef = useRef<string | null>(establishedId);
  activeEstablishmentRef.current = establishedId;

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
    closeId?: string;
    historical?: boolean;
  } | null>(null);
  const [closeBasis, setCloseBasis] = useState<{
    openingVersion: number;
    withdrawalsTotalMinor: string;
    cashSalesMinor: string;
    cashCountId: string | null;
    expectedCashMinor: string | null;
    profitMinor: string | null;
  } | null>(null);
  const [countedCash, setCountedCash] = useState('');
  const [closeCashError, setCloseCashError] = useState<string | null>(null);
  const [verifiedOpening, setVerifiedOpening] = useState('');
  const [reopenError, setReopenError] = useState<string | null>(null);
  const [shiftNotice, setShiftNotice] = useState<string | null>(null);
  const [pendingState, setPendingState] = useState<PendingScopeState>({
    establishmentId: null,
    shiftId: null,
    status: 'unknown',
    items: [],
  });
  const [pendingCleanups, setPendingCleanups] = useState<PendingCleanupFailure[]>([]);
  const [storedRecovery, setStoredRecovery] = useState<StoredRecoveryState>({
    establishmentId: null,
    status: 'unknown',
    scopes: [],
  });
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
    setCloseBasis(null);
    setVerifiedOpening('');
    setReopenError(null);
    setShiftNotice(null);
    setPendingState({
      establishmentId: establishmentId ?? null,
      shiftId: null,
      status: 'unknown',
      items: [],
    });
    const loadedScopes = establishmentId
      ? readPendingScopes(establishmentId)
      : [];
    setStoredRecovery((previous) => {
      if (!establishmentId) {
        return { establishmentId: null, status: 'ready', scopes: [] };
      }
      if (loadedScopes === null) {
        return {
          establishmentId,
          status: 'unknown',
          scopes:
            previous.establishmentId === establishmentId ? previous.scopes : [],
        };
      }
      return { establishmentId, status: 'ready', scopes: loadedScopes };
    });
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
  const latestSelectedClose = selectedShift ? latestClose(selectedShift) : null;
  const selectedClose =
    selectedShift?.status === 'closed' &&
    latestSelectedClose &&
    !latestSelectedClose.reopenedAt
      ? latestSelectedClose
      : null;

  const activeScopeRef = useRef<string | null>(null);
  const activeScopeKey =
    establishmentId && selectedShift
      ? `${establishmentId}:${selectedShift.id}`
      : null;
  activeScopeRef.current = activeScopeKey;
  const pendingScopeMatches =
    selectedShift != null &&
    establishmentId != null &&
    pendingState.establishmentId === establishmentId &&
    pendingState.shiftId === selectedShift.id;
  const pendingWithdrawals = pendingScopeMatches ? pendingState.items : [];
  const pendingReadStatus: PendingScopeState['status'] = pendingScopeMatches
    ? pendingState.status
    : 'unknown';
  const visiblePendingCleanups =
    selectedShift && establishmentId
      ? pendingCleanups.filter(
          (item) =>
            item.establishmentId === establishmentId &&
            item.shiftId === selectedShift.id,
        )
      : [];
  const storedScopesForCurrent =
    storedRecovery.establishmentId === establishmentId
      ? storedRecovery.scopes
      : [];
  const storedScopesUnknown =
    establishmentId != null &&
    storedRecovery.establishmentId === establishmentId &&
    storedRecovery.status === 'unknown';
  const externalRecoveryScopes = (() => {
    const scopes = new Map<
      string,
      {
        shiftId: string;
        pending: PendingWithdrawal[];
        cleanups: Map<string, PendingCleanupFailure>;
      }
    >();
    if (!establishmentId) return [];
    for (const scope of storedScopesForCurrent) {
      if (scope.shiftId === selectedShift?.id) continue;
      scopes.set(scope.shiftId, {
        shiftId: scope.shiftId,
        pending: scope.pending,
        cleanups: new Map(
          scope.cleanups.map((cleanup) => [
            cleanup.key,
            {
              establishmentId,
              shiftId: scope.shiftId,
              key: cleanup.key,
              item: {
                key: cleanup.key,
                openingVersion: cleanup.openingVersion,
                amountMinor: cleanup.amountMinor,
                withdrawnByName: cleanup.withdrawnByName,
              },
              outcome: cleanup.outcome,
            },
          ]),
        ),
      });
    }
    for (const cleanup of pendingCleanups) {
      if (cleanup.establishmentId !== establishmentId) continue;
      if (cleanup.shiftId === selectedShift?.id) continue;
      let scope = scopes.get(cleanup.shiftId);
      if (!scope) {
        scope = {
          shiftId: cleanup.shiftId,
          pending: [],
          cleanups: new Map(),
        };
        scopes.set(cleanup.shiftId, scope);
      }
      scope.pending = scope.pending.filter(
        (item) => item.key !== cleanup.key,
      );
      scope.cleanups.set(cleanup.key, cleanup);
    }
    return Array.from(scopes.values())
      .map((scope) => ({
        shiftId: scope.shiftId,
        pending: scope.pending,
        cleanups: Array.from(scope.cleanups.values()),
      }))
      .filter(
        (scope) => scope.pending.length > 0 || scope.cleanups.length > 0,
      );
  })();

  const loadPendingWithdrawals = useCallback(
    (establishment: string, shiftId: string) => {
      const stored = readPendingState(establishment, shiftId);
      const resolvedKeys = new Set(
        pendingCleanups
          .filter(
            (item) =>
              item.establishmentId === establishment &&
              item.shiftId === shiftId,
          )
          .map((item) => item.key),
      );
      setPendingState((previous) => {
        const retained =
          previous.establishmentId === establishment &&
          previous.shiftId === shiftId
            ? previous.items
            : [];
        if (stored === null) {
          // Sin almacenamiento o con lectura fallida se conserva el respaldo
          // en memoria, pero la lectura sigue desconocida y bloquea retiros
          // nuevos hasta completarla.
          return {
            establishmentId: establishment,
            shiftId,
            status: 'unknown',
            items: retained,
          };
        }
        return {
          establishmentId: establishment,
          shiftId,
          status: 'ready',
          items: stored.pending.filter((item) => !resolvedKeys.has(item.key)),
        };
      });
      if (stored === null) return;
      setPendingCleanups((current) => {
        const others = current.filter(
          (item) =>
            !(
              item.establishmentId === establishment &&
              item.shiftId === shiftId
            ),
        );
        const scoped = current.filter(
          (item) =>
            item.establishmentId === establishment &&
            item.shiftId === shiftId,
        );
        const merged = new Map<string, PendingCleanupFailure>();
        for (const cleanup of stored.cleanups) {
          merged.set(cleanup.key, {
            establishmentId: establishment,
            shiftId,
            key: cleanup.key,
            item: {
              key: cleanup.key,
              openingVersion: cleanup.openingVersion,
              amountMinor: cleanup.amountMinor,
              withdrawnByName: cleanup.withdrawnByName,
            },
            outcome: cleanup.outcome,
          });
        }
        for (const item of scoped) {
          if (!merged.has(item.key)) merged.set(item.key, item);
        }
        const next = [...others, ...Array.from(merged.values())];
        return sameCleanupFailures(current, next) ? current : next;
      });
    },
    [pendingCleanups],
  );

  useEffect(() => {
    if (!establishmentId || !selectedShift) {
      setPendingState({
        establishmentId: establishmentId ?? null,
        shiftId: null,
        status: 'unknown',
        items: [],
      });
      return;
    }
    loadPendingWithdrawals(establishmentId, selectedShift.id);
  }, [
    establishmentId,
    selectedShift?.id,
    shiftsQuery.data,
    loadPendingWithdrawals,
  ]);
  // Cada cierre congela su moneda: se agrupa por moneda para no sumar unidades
  // menores de monedas distintas ni formatearlas con la moneda actual.
  const closedTotalsByCurrency = todayShifts.reduce((totals, shift) => {
    const close = latestClose(shift);
    if (!close) return totals;
    const code = close.currency || 'COP';
    totals.set(code, (totals.get(code) ?? 0n) + closeTotals(close).totalMinor);
    return totals;
  }, new Map<string, bigint>());

  // La operación diaria y las consultas de turnos usan rangos distintos.
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: shiftKeys.venue(establishmentId ?? 'none') });

  function refreshStoredScopes(establishment: string) {
    if (activeEstablishmentRef.current !== establishment) return;
    const loadedScopes = readPendingScopes(establishment);
    setStoredRecovery((previous) => {
      if (loadedScopes === null) {
        return {
          establishmentId: establishment,
          status: 'unknown',
          scopes:
            previous.establishmentId === establishment ? previous.scopes : [],
        };
      }
      return { establishmentId: establishment, status: 'ready', scopes: loadedScopes };
    });
  }

  function retryStoredScopes() {
    if (establishmentId) refreshStoredScopes(establishmentId);
  }

  function removeStoredRecord(
    establishment: string,
    shiftId: string,
    key: string,
  ) {
    setStoredRecovery((previous) => {
      if (previous.establishmentId !== establishment) return previous;
      let changed = false;
      const scopes = previous.scopes
        .map((scope) => {
          if (scope.shiftId !== shiftId) return scope;
          const pending = scope.pending.filter((item) => item.key !== key);
          const cleanups = scope.cleanups.filter((item) => item.key !== key);
          if (
            pending.length === scope.pending.length &&
            cleanups.length === scope.cleanups.length
          ) {
            return scope;
          }
          changed = true;
          return { ...scope, pending, cleanups };
        })
        .filter((scope) => scope.pending.length > 0 || scope.cleanups.length > 0);
      return changed ? { ...previous, scopes } : previous;
    });
  }

  function removePendingFromMemory(
    establishment: string,
    shiftId: string,
    key: string,
  ) {
    setPendingState((previous) => {
      if (
        previous.establishmentId !== establishment ||
        previous.shiftId !== shiftId
      ) {
        return previous;
      }
      return {
        ...previous,
        items: previous.items.filter((item) => item.key !== key),
      };
    });
  }

  function registerCleanupFailure(
    input: WithdrawMutationInput,
    outcome: PendingCleanupFailure['outcome'],
  ) {
    setPendingCleanups((current) => {
      if (
        current.some(
          (item) =>
            item.establishmentId === input.establishmentId &&
            item.shiftId === input.shiftId &&
            item.key === input.key,
        )
      ) {
        return current;
      }
      return [
        ...current,
        {
          establishmentId: input.establishmentId,
          shiftId: input.shiftId,
          key: input.key,
          item: {
            key: input.key,
            openingVersion: input.openingVersion,
            amountMinor: input.amountMinor,
            withdrawnByName: input.withdrawnByName,
          },
          outcome,
        },
      ];
    });
  }

  function settlePendingRemoval(
    input: WithdrawMutationInput,
    outcome: PendingCleanupFailure['outcome'],
  ) {
    removePendingFromMemory(
      input.establishmentId,
      input.shiftId,
      input.key,
    );
    if (
      !clearPendingWithdrawal(
        input.establishmentId,
        input.shiftId,
        input.key,
      )
    ) {
      markPendingResolved(
        input.establishmentId,
        input.shiftId,
        {
          key: input.key,
          openingVersion: input.openingVersion,
          amountMinor: input.amountMinor,
          withdrawnByName: input.withdrawnByName,
        },
        outcome,
      );
      registerCleanupFailure(input, outcome);
    } else {
      removeStoredRecord(input.establishmentId, input.shiftId, input.key);
    }
    refreshStoredScopes(input.establishmentId);
  }

  function retryPendingCleanup(failure: PendingCleanupFailure) {
    if (
      !clearPendingWithdrawal(
        failure.establishmentId,
        failure.shiftId,
        failure.key,
      )
    ) {
      return;
    }
    removeStoredRecord(
      failure.establishmentId,
      failure.shiftId,
      failure.key,
    );
    setPendingCleanups((current) =>
      current.filter(
        (item) =>
          !(
            item.establishmentId === failure.establishmentId &&
            item.shiftId === failure.shiftId &&
            item.key === failure.key
          ),
      ),
    );
    refreshStoredScopes(failure.establishmentId);
  }

  function retryPendingRead() {
    if (!establishmentId || !selectedShift) return;
    setWithdrawError(null);
    loadPendingWithdrawals(establishmentId, selectedShift.id);
  }

  const openMutation = useMutation({
    mutationFn: (input: CreateShiftInput) => openShift(establishmentId!, input),
    onSuccess: async () => {
      setOpenError(null);
      await invalidate();
    },
  });

  const closeMutation = useMutation({
    mutationFn: (input: {
      shiftId: string;
      countedCashMinor: number | string;
      openingVersion: number;
      withdrawalsTotalMinor: string;
      cashSalesMinor: string;
      cashCountId?: string;
    }) =>
      closeShift(establishmentId!, input.shiftId, {
        countedCashMinor: input.countedCashMinor,
        openingVersion: input.openingVersion,
        withdrawalsTotalMinor: input.withdrawalsTotalMinor,
        cashSalesMinor: input.cashSalesMinor,
        ...(input.cashCountId ? { cashCountId: input.cashCountId } : {}),
      }),
    onSuccess: async (result) => {
      setConfirmAction(null);
      setCloseBasis(null);
      setCountedCash('');
      setCloseCashError(null);
      setShiftNotice(
        result?.status === 'open' && result.pendingCashCountId
          ? 'Conteo declarado. Otra persona autorizada debe contarlo por separado para confirmar el cierre.'
          : null,
      );
      if (result?.id) setSelectedShiftId(result.id);
      await invalidate();
    },
    onError: async (error) => {
      const code = error instanceof ApiError ? error.code : null;
      if (
        code === 'SHIFT_CASH_CHANGED' ||
        code === 'SHIFT_OPENING_CHANGED' ||
        code === 'SHIFT_COUNT_CHANGED' ||
        code === 'SHIFT_ALREADY_CLOSED'
      ) {
        setConfirmAction(null);
        setCloseBasis(null);
        setCountedCash('');
        setCloseCashError(null);
        setShiftNotice(apiMessage(error));
        await invalidate();
      }
    },
  });

  // Ningún error de la API descarta el pendiente: la API valida DTO y
  // Idempotency-Key y ubica el turno antes de consultar la clave, así que un
  // 400 o un 404 puede rechazar el reintento sin demostrar que el primer envío
  // no se aplicó. Se conserva la clave hasta confirmación o reintento
  // autoritativo con el mismo idempotente.
  const withdrawMutation = useMutation({
    mutationFn: (input: WithdrawMutationInput) =>
      createShiftWithdrawal(
        input.establishmentId,
        input.shiftId,
        {
          openingVersion: input.openingVersion,
          amountMinor: input.amountMinor,
          withdrawnByName: input.withdrawnByName,
        },
        input.key,
      ),
    onSuccess: async (_result, input) => {
      settlePendingRemoval(input, 'confirmed');
      if (
        activeScopeRef.current ===
        `${input.establishmentId}:${input.shiftId}`
      ) {
        setWithdrawAmount('');
        setWithdrawName('');
        setWithdrawError(null);
        setShiftNotice(null);
      }
      await invalidate();
    },
  });

  const reopenMutation = useMutation({
    mutationFn: (input: {
      shiftId: string;
      closeId: string;
      verifiedOpeningCashMinor?: number;
    }) =>
      reopenShift(establishmentId!, input.shiftId, {
        closeId: input.closeId,
        ...(input.verifiedOpeningCashMinor !== undefined
          ? { verifiedOpeningCashMinor: input.verifiedOpeningCashMinor }
          : {}),
      }),
    onSuccess: async () => {
      setConfirmAction(null);
      setVerifiedOpening('');
      setReopenError(null);
      setShiftNotice(null);
      await invalidate();
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.code === 'SHIFT_CLOSE_CHANGED') {
        setConfirmAction(null);
        setVerifiedOpening('');
        setReopenError(null);
        setShiftNotice(apiMessage(error));
        await invalidate();
      }
    },
  });

  const reassignMutation = useMutation({
    mutationFn: (input: {
      shiftId: string;
      openingVersion: number;
      responsibleUserId: string;
    }) =>
      reassignShiftResponsible(establishmentId!, input.shiftId, {
        openingVersion: input.openingVersion,
        responsibleUserId: input.responsibleUserId,
      }),
    onSuccess: async () => {
      await invalidate();
    },
  });

  const confirmShift = todayShifts.find(
    (shift) => shift.id === confirmAction?.shiftId,
  );
  const confirmMutation =
    confirmAction?.kind === 'reopen' ? reopenMutation : closeMutation;
  const confirmError =
    confirmAction?.kind === 'reopen'
      ? reopenError ?? (reopenMutation.isError ? apiMessage(reopenMutation.error) : null)
      : closeCashError ??
        (closeMutation.isError ? apiMessage(closeMutation.error) : null);

  function beginClose(shift: (typeof todayShifts)[number]) {
    if (
      shift.openingVersion == null ||
      shift.cashSalesMinor == null ||
      shift.withdrawalsTotalMinor == null
    ) {
      setShiftNotice('Recarga el turno antes de cerrar: faltan los datos de caja de la apertura.');
      return;
    }
    const display = liveCashDisplay(shift);
    closeMutation.reset();
    setCountedCash('');
    setCloseCashError(null);
    setCloseBasis({
      openingVersion: shift.openingVersion,
      withdrawalsTotalMinor: shift.withdrawalsTotalMinor,
      cashSalesMinor: shift.cashSalesMinor,
      cashCountId: shift.pendingCashCountId ?? null,
      expectedCashMinor: display.expectedCashMinor,
      profitMinor: display.profitMinor,
    });
    setConfirmAction({ kind: 'close', shiftId: shift.id });
  }

  function beginReopen(shift: (typeof todayShifts)[number]) {
    const close = latestClose(shift);
    if (!close) {
      setShiftNotice('El turno no tiene un cierre vigente para reabrir.');
      return;
    }
    reopenMutation.reset();
    setVerifiedOpening('');
    setReopenError(null);
    setConfirmAction({
      kind: 'reopen',
      shiftId: shift.id,
      closeId: close.id,
      historical: close.countedCashMinor == null,
    });
  }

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
    const openingCashMinor = pesosToMinor(openCash, currency);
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
              <strong>
                {closedTotalsByCurrency.size
                  ? [...closedTotalsByCurrency.entries()]
                      .sort(([left], [right]) => left.localeCompare(right))
                      .map(([code, total]) => formatMinor(total.toString(), code))
                      .join(' · ')
                  : formatMinor('0', currency)}
              </strong>
              <span>Cobrado en turnos cerrados</span>
            </article>
          </div>

          {shiftNotice && (
            <p className="dash-empty" role="status">
              {shiftNotice}
            </p>
          )}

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
                      const rowCurrency = close?.currency || currency;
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
                                  onChange={(event) => {
                                    if (shift.openingVersion == null) {
                                      setShiftNotice('Recarga el turno antes de reasignar el responsable.');
                                      return;
                                    }
                                    reassignMutation.mutate({
                                      shiftId: shift.id,
                                      openingVersion: shift.openingVersion,
                                      responsibleUserId: event.target.value,
                                    });
                                  }}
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
                          <td>{formatCashMinor(shift.openingCashMinor, rowCurrency)}</td>
                          <td>
                            {close && totals
                              ? `${formatMinor(totals.totalMinor.toString(), rowCurrency)} · ${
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
                                  onClick={() => beginClose(shift)}
                                  disabled={closeMutation.isPending}
                                >
                                  Cerrar turno
                                </button>
                              )}
                              {shift.status === 'closed' && canReopen && (
                                <button
                                  type="button"
                                  className="button button-ghost"
                                  onClick={() => beginReopen(shift)}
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
                Caja inicial:{' '}
                {formatCashMinor(
                  selectedShift.openingCashMinor,
                  selectedClose?.currency ?? currency,
                )}
              </p>
            )}
            {selectedShift?.pendingCashCountId && (
              <p className="dash-empty" role="status">
                Hay un conteo declarado pendiente de verificación. Otra persona
                autorizada debe contar por separado para confirmar el cierre.
              </p>
            )}
            {selectedShift && (
              <>
                {!selectedClose && (
                  <>
                    <p className="dash-empty">
                      Este turno sigue abierto: los ingresos por medio de pago aparecen
                      cuando se cierre.
                    </p>
                    <div className="dash-report-stats">
                      <article>
                        <strong>
                          {formatCashMinor(
                            liveCashDisplay(selectedShift).expectedCashMinor,
                            currency,
                          )}
                        </strong>
                        <span>Efectivo esperado</span>
                      </article>
                      <article>
                        <strong>
                          {formatCashMinor(liveCashDisplay(selectedShift).profitMinor, currency)}
                        </strong>
                        <span>Ganancia</span>
                      </article>
                      <article>
                        <strong>
                          {formatCashMinor(
                            liveCashDisplay(selectedShift).withdrawalsTotalMinor,
                            currency,
                          )}
                        </strong>
                        <span>Retiros</span>
                      </article>
                    </div>
                    {(selectedShift.withdrawals ?? []).length > 0 && (
                      <ul className="dash-close-list">
                        {(selectedShift.withdrawals ?? []).map((withdrawal) => (
                          <li key={withdrawal.id}>
                            <span>{formatMinor(withdrawal.amountMinor, currency)}</span>
                            <span>{withdrawalTaker(withdrawal)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
                {canClose &&
                  canManageCash &&
                  pendingReadStatus === 'unknown' && (
                    <div className="dash-empty">
                      <p className="dash-form-error" role="alert">
                        No se pudieron leer los retiros pendientes de este turno.
                        Para evitar duplicados, no se pueden registrar retiros
                        nuevos hasta completar la lectura.
                      </p>
                      {withdrawError && (
                        <p className="dash-form-error">{withdrawError}</p>
                      )}
                      <button
                        type="button"
                        className="button button-ghost"
                        onClick={retryPendingRead}
                      >
                        Reintentar lectura
                      </button>
                    </div>
                  )}
                {canClose &&
                  canManageCash &&
                  pendingWithdrawals.length > 0 && (
                    <div className="dash-empty">
                      <p>
                        {pendingWithdrawals.length === 1
                          ? 'Retiro pendiente de confirmar:'
                          : 'Retiros pendientes de confirmar:'}
                      </p>
                      <ul>
                        {pendingWithdrawals.map((pending) => (
                          <li key={pending.key}>
                            <span>
                              {formatMinor(String(pending.amountMinor), currency)} ·{' '}
                              {pending.withdrawnByName}
                            </span>{' '}
                            <button
                              type="button"
                              className="button button-ghost"
                              disabled={withdrawMutation.isPending}
                              onClick={() =>
                                withdrawMutation.mutate({
                                  establishmentId: establishmentId!,
                                  shiftId: selectedShift.id,
                                  openingVersion: pending.openingVersion,
                                  amountMinor: pending.amountMinor,
                                  withdrawnByName: pending.withdrawnByName,
                                  key: pending.key,
                                })
                              }
                            >
                              {withdrawMutation.isPending
                                ? 'Reintentando…'
                                : 'Reintentar retiro'}
                            </button>
                            {withdrawMutation.isError &&
                              withdrawMutation.variables?.establishmentId ===
                                establishmentId &&
                              withdrawMutation.variables?.shiftId ===
                                selectedShift.id &&
                              withdrawMutation.variables?.key === pending.key && (
                                <p className="dash-form-error" role="alert">
                                  {apiMessage(withdrawMutation.error)}
                                </p>
                              )}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                {canClose &&
                  canManageCash &&
                  visiblePendingCleanups.length > 0 && (
                    <div className="dash-empty">
                      <p className="dash-form-error" role="alert">
                        {visiblePendingCleanups.length === 1
                          ? 'Un retiro ya resuelto no se pudo quitar del almacenamiento local de este navegador.'
                          : 'Algunos retiros ya resueltos no se pudieron quitar del almacenamiento local de este navegador.'}
                      </p>
                      <ul>
                        {visiblePendingCleanups.map((cleanup) => (
                          <li key={`${cleanup.shiftId}:${cleanup.key}`}>
                            <span>
                              {cleanup.outcome === 'confirmed'
                                ? 'Retiro confirmado'
                                : 'Retiro rechazado'}{' '}
                              ·{' '}
                              {formatMinor(String(cleanup.item.amountMinor), currency)} ·{' '}
                              {cleanup.item.withdrawnByName}
                            </span>{' '}
                            <button
                              type="button"
                              className="button button-ghost"
                              onClick={() => retryPendingCleanup(cleanup)}
                            >
                              Reintentar limpieza
                            </button>
                          </li>
                        ))}
                      </ul>
                      <p>
                        Reintentar la limpieza solo borra la clave local; no
                        vuelve a registrar el retiro.
                      </p>
                    </div>
                  )}
                {canClose &&
                  canManageCash &&
                  selectedShift.status === 'open' &&
                  pendingReadStatus === 'ready' &&
                  pendingWithdrawals.length === 0 && (
                  <form
                    className="movements-filters"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (pendingReadStatus !== 'ready') {
                        setWithdrawError(
                          'Reintenta la lectura de retiros pendientes antes de registrar otro retiro.',
                        );
                        return;
                      }
                      const amountMinor = pesosToMinor(withdrawAmount, currency);
                      if (amountMinor == null || amountMinor < 1) {
                        setWithdrawError('El retiro debe ser un entero en pesos mayor que 0.');
                        return;
                      }
                      const name = withdrawName.trim();
                      if (name.length < 2) {
                        setWithdrawError('Indica quién retiró el dinero.');
                        return;
                      }
                      if (selectedShift.openingVersion == null) {
                        setWithdrawError('Recarga el turno antes de registrar retiros.');
                        return;
                      }
                      const pending: PendingWithdrawal = {
                        key: newWithdrawalKey(),
                        openingVersion: selectedShift.openingVersion,
                        amountMinor,
                        withdrawnByName: name,
                      };
                      if (
                        !savePendingWithdrawal(
                          establishmentId!,
                          selectedShift.id,
                          pending,
                        )
                      ) {
                        setWithdrawError(
                          'No se pudo guardar la clave del retiro en este navegador; no se envió.',
                        );
                        return;
                      }
                      refreshStoredScopes(establishmentId!);
                      setPendingState((current) => {
                        if (
                          current.establishmentId !== establishmentId ||
                          current.shiftId !== selectedShift.id
                        ) {
                          return current;
                        }
                        return {
                          ...current,
                          items: [
                            ...current.items.filter(
                              (item) => item.key !== pending.key,
                            ),
                            pending,
                          ],
                        };
                      });
                      setWithdrawError(null);
                      withdrawMutation.mutate({
                        establishmentId: establishmentId!,
                        shiftId: selectedShift.id,
                        ...pending,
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
                    {withdrawMutation.isError &&
                      withdrawMutation.variables?.establishmentId ===
                        establishmentId &&
                      withdrawMutation.variables?.shiftId ===
                        selectedShift.id && (
                        <p className="dash-form-error" role="alert">
                          {apiMessage(withdrawMutation.error)}
                        </p>
                      )}
                  </form>
                )}
              </>
            )}
            {selectedClose && (
              <ShiftCloseSummary close={selectedClose} timeZone={timeZone} />
            )}
          </section>

          {canClose &&
            canManageCash &&
            !shiftsQuery.isPending &&
            (storedScopesUnknown || externalRecoveryScopes.length > 0) && (
              <section
                className="dash-card"
                aria-labelledby="stored-recovery-title"
              >
                <div className="dash-card-head">
                  <h2 id="stored-recovery-title">
                    Retiros pendientes de otros turnos
                  </h2>
                </div>
                {storedScopesUnknown && (
                  <div className="dash-empty">
                    <p className="dash-form-error" role="alert">
                      No se pudieron leer los retiros guardados de otros turnos
                      en este navegador. Los que ya se conocían siguen visibles;
                      vuelve a intentar la lectura para actualizarlos.
                    </p>
                    <button
                      type="button"
                      className="button button-ghost"
                      onClick={retryStoredScopes}
                    >
                      Reintentar lectura de otros turnos
                    </button>
                  </div>
                )}
                {externalRecoveryScopes.length > 0 && (
                  <p>
                    Estos registros siguen guardados en este navegador aunque el
                    turno ya no aparezca en la lista del día. Reintentar usa la
                    misma clave; no registra un retiro nuevo.
                  </p>
                )}
                {externalRecoveryScopes.map((scope) => (
                  <div key={scope.shiftId} className="dash-empty">
                    <p>Turno {scope.shiftId}</p>
                    {scope.pending.length > 0 && (
                      <>
                        <p>
                          {scope.pending.length === 1
                            ? 'Retiro pendiente de confirmar:'
                            : 'Retiros pendientes de confirmar:'}
                        </p>
                        <ul>
                          {scope.pending.map((pending) => (
                            <li key={pending.key}>
                              <span>
                                {formatMinor(String(pending.amountMinor), currency)} ·{' '}
                                {pending.withdrawnByName}
                              </span>{' '}
                              <button
                                type="button"
                                className="button button-ghost"
                                disabled={withdrawMutation.isPending}
                                onClick={() =>
                                  withdrawMutation.mutate({
                                    establishmentId: establishmentId!,
                                    shiftId: scope.shiftId,
                                    openingVersion: pending.openingVersion,
                                    amountMinor: pending.amountMinor,
                                    withdrawnByName: pending.withdrawnByName,
                                    key: pending.key,
                                  })
                                }
                              >
                                {withdrawMutation.isPending
                                  ? 'Reintentando…'
                                  : 'Reintentar retiro'}
                              </button>
                              {withdrawMutation.isError &&
                                withdrawMutation.variables?.establishmentId ===
                                  establishmentId &&
                                withdrawMutation.variables?.shiftId ===
                                  scope.shiftId &&
                                withdrawMutation.variables?.key ===
                                  pending.key && (
                                  <p className="dash-form-error" role="alert">
                                    {apiMessage(withdrawMutation.error)}
                                  </p>
                                )}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {scope.cleanups.length > 0 && (
                      <>
                        <p className="dash-form-error" role="alert">
                          {scope.cleanups.length === 1
                            ? 'Un retiro ya resuelto no se pudo quitar del almacenamiento local de este navegador.'
                            : 'Algunos retiros ya resueltos no se pudieron quitar del almacenamiento local de este navegador.'}
                        </p>
                        <ul>
                          {scope.cleanups.map((cleanup) => (
                            <li key={`${cleanup.shiftId}:${cleanup.key}`}>
                              <span>
                                {cleanup.outcome === 'confirmed'
                                  ? 'Retiro confirmado'
                                  : 'Retiro rechazado'}{' '}
                                ·{' '}
                                {formatMinor(String(cleanup.item.amountMinor), currency)} ·{' '}
                                {cleanup.item.withdrawnByName}
                              </span>
                              <button
                                type="button"
                                className="button button-ghost"
                                onClick={() => retryPendingCleanup(cleanup)}
                              >
                                Reintentar limpieza
                              </button>
                            </li>
                          ))}
                        </ul>
                        <p>
                          Reintentar la limpieza solo borra la clave local; no
                          vuelve a registrar el retiro.
                        </p>
                      </>
                    )}
                  </div>
                ))}
              </section>
            )}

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
                          {formatMinor(booking.totalMinor, currency)}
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
                    <span>{formatMinor(booking.totalMinor, currency)}</span>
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
                          {formatMinor(closeTotals(close).totalMinor.toString(), close.currency)}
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
            ? confirmAction.historical
              ? 'Este cierre histórico no tiene conteo. Verifica el fondo inicial con los comprobantes y envíalo para reabrir; la foto original se conserva.'
              : 'El turno vuelve a estar abierto. La foto anterior se conserva marcada como reabierta y el próximo cierre creará una nueva.'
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
        error={confirmError}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === 'close') {
            const countedCashMinor = cashCountFromPesos(countedCash, currency);
            if (countedCashMinor == null) {
              setCloseCashError(
                'El efectivo contado debe ser un entero en pesos, sin centavos. No se completa un conteo omitido con cero.',
              );
              return;
            }
            if (!closeBasis) {
              setCloseCashError('Vuelve a abrir el cierre para tomar los totales del turno.');
              return;
            }
            setCloseCashError(null);
            closeMutation.mutate({
              shiftId: confirmAction.shiftId,
              countedCashMinor,
              openingVersion: closeBasis.openingVersion,
              withdrawalsTotalMinor: closeBasis.withdrawalsTotalMinor,
              cashSalesMinor: closeBasis.cashSalesMinor,
              ...(closeBasis.cashCountId ? { cashCountId: closeBasis.cashCountId } : {}),
            });
            return;
          }
          let verifiedOpeningCashMinor: number | undefined;
          if (confirmAction.historical) {
            const normalizedOpening = verifiedOpening
              .replace(/\./g, '')
              .replace(/\s/g, '');
            const parsed = /^\d+$/.test(normalizedOpening)
              ? pesosToMinor(verifiedOpening, currency)
              : null;
            if (parsed == null) {
              setReopenError(
                'Indica un fondo inicial verificado entero en pesos, sin centavos, incluso si es 0.',
              );
              return;
            }
            verifiedOpeningCashMinor = parsed;
          }
          if (!confirmAction.closeId) {
            setReopenError('Selecciona un cierre vigente del turno.');
            return;
          }
          setReopenError(null);
          reopenMutation.mutate({
            shiftId: confirmAction.shiftId,
            closeId: confirmAction.closeId,
            ...(verifiedOpeningCashMinor !== undefined
              ? { verifiedOpeningCashMinor }
              : {}),
          });
        }}
        onClose={() => {
          if (!confirmMutation.isPending) {
            setConfirmAction(null);
            setCloseBasis(null);
            setCloseCashError(null);
            setReopenError(null);
            setVerifiedOpening('');
          }
        }}
      >
        {confirmAction?.kind === 'close' && confirmShift && (
          <>
            {closeBasis && (
              <p className="dash-empty">
                Efectivo esperado:{' '}
                {formatCashMinor(closeBasis.expectedCashMinor, currency)}
                {' · '}
                Ganancia: {formatCashMinor(closeBasis.profitMinor, currency)}
              </p>
            )}
            {closeBasis && (
              <p className="dash-empty">
                Versión {closeBasis.openingVersion} · efectivo de reservas{' '}
                {formatCashMinor(closeBasis.cashSalesMinor, currency)} · retiros{' '}
                {formatCashMinor(closeBasis.withdrawalsTotalMinor, currency)}
              </p>
            )}
            {closeBasis?.cashCountId && (
              <p className="dash-empty">
                {canManageCash
                  ? 'Verificarás con tu propio conteo la declaración pendiente.'
                  : 'Tu conteo reemplazará la declaración pendiente vigente.'}
              </p>
            )}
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
        {confirmAction?.kind === 'reopen' && confirmAction.historical && (
          <label className="filter-field">
            <span>Fondo inicial verificado (pesos)</span>
            <input
              inputMode="numeric"
              value={verifiedOpening}
              onChange={(event) => setVerifiedOpening(event.target.value)}
              placeholder="0"
            />
          </label>
        )}
      </ConfirmDialog>
    </section>
  );
}
