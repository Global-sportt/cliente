export const shift = {
  id: 's1',
  establishmentId: 'e1',
  date: '2026-12-13',
  startsAt: '2026-12-13T13:00:00.000Z',
  endsAt: '2026-12-13T21:00:00.000Z',
  status: 'open' as const,
  responsibleUserId: 'u1',
  openedAt: '2026-12-13T12:58:00.000Z',
  openedByUserId: 'u1',
  closedAt: null,
  closedByUserId: null,
  closes: [],
};

export const makeHttp200Response = () => ({ status: 200, data: [shift] });

export const mockFetchShifts = 'e 1';

export const mockFetchShifts2 = '2026-12-01';

export const mockFetchShifts3 = '2026-12-31';

export const makeHttp201Shift = () => ({ status: 201, data: shift });

export const makeOpenShift = () => ({
  date: '2026-12-13',
  startTime: '08:00',
  endTime: '16:00',
  responsibleUserId: 'u1',
});

export const makeClosedStatus = () => ({ status: 200, data: { ...shift, status: 'closed' as const } });

export const makeCloseShift = () => ({ countedCashMinor: 0 });

export const makeCloseShift2 = () => ({
  countedCashMinor: 4_500_000,
  adjustments: [{ paymentMethod: 'cash' as const, amountMinor: 5000, reason: 'Propina' as const }],
});

export const makeHttp200Response2 = () => ({ status: 200, data: [] });

export const mockFetchShiftWithdrawals = 'e1';

export const mockFetchShiftWithdrawals2 = 's1';

export const makeHttp201Id = () => ({
  status: 201,
  data: {
    id: 'w1',
    amountMinor: '1000000',
    withdrawnAt: '2026-12-13T16:00:00.000Z',
    recordedByUserId: 'u1',
    withdrawnByUserId: null,
    withdrawnByName: 'Caja',
  },
});

export const makeShiftWithdrawalInput = () => ({
  amountMinor: 1_000_000,
  withdrawnByName: 'Caja',
});

export const makeHttp200Shift = () => ({ status: 200, data: shift });

export const makeRunLateSessionSwitch = () => ({ url: '/establishments/e1/shifts', method: 'get' as const });

export const makeRunLateSessionSwitch2 = () => ({ url: '/establishments/e1/shifts/s1/close', method: 'post' as const });

export const sampleData = {
  e1Id: 'e1',
  s1: 's 1',
  s1Id: 's1',
  u2Id: 'u2',
} as const;
