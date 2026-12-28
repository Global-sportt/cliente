export const makeDayHasOpenShiftsError = () => ({
  status: 409,
  code: 'DAY_HAS_OPEN_SHIFTS' as const,
  message: 'Hay turnos abiertos.',
});

export const makeDayAlreadyClosedError = () => ({
  status: 409,
  code: 'DAY_ALREADY_CLOSED' as const,
  message: 'El día ya está cerrado.',
});

export const makePermissionDeniedError = () => ({
  status: 403,
  code: 'PERMISSION_DENIED' as const,
  message: 'Sin permiso.',
});

export const makeCanOverrideOpenShifts = () => ({ hasUpdatePermission: true });

export const makeCanOverrideOpenShifts2 = () => ({ hasUpdatePermission: false });

export const makeAttempted = () => ({ establishmentId: 'est-1', date: '2026-12-05' });

export const makeOpenShiftsConflictTarget = () => ({
  establishmentId: 'est-2',
  date: '2026-12-05',
});

export const makeOpenShiftsConflictTarget2 = () => ({
  establishmentId: 'est-1',
  date: '2026-12-06',
});

export const makeInternalError = () => ({
  status: 500,
  code: 'INTERNAL' as const,
  message: 'boom',
});
