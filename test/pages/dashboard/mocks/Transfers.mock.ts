export const makePendingMockedResponse = () => ({ id: 'abc', status: 'pending' as const });

export const makePendingId = () => ({
  id: 'p',
  amountMinor: '49900',
  currency: 'COP' as const,
  status: 'pending' as const,
  startsAt: '',
  endsAt: '',
  dueAt: '',
  paidAt: null,
});

export const makeInput = () => ({ target: { value: '1234567890123456' } });

export const makeInput2 = () => ({ target: { value: 'ABC123' } });

export const makeMockedResponse = () => ([
  {
    id: 'report',
    venue: 'Sede',
    periodStatus: 'failed',
    bankReference: 'ABC123',
    amountMinor: '49900',
    startsAt: '2027-01-01',
  },
]);
