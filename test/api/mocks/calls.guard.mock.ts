export const makeOpenNormalizeCall = () => ({
  id: 'call-9',
  description: 'Partido abierto el domingo.',
  slots: 4,
  status: 'open' as const,
  participants: [
    { userId: 'p-1', joinedAt: '2026-12-10T10:00:00.000Z' },
    { userId: 7, joinedAt: '2026-12-10T10:00:00.000Z' },
    null,
  ],
});

export const makeClosedNormalizeCall = () => ({
  id: 'call-9',
  description: 'Sin cupos.',
  slots: 1,
  status: 'closed' as const,
  participants: [
    { userId: 'p-1', joinedAt: '2026-12-10T10:00:00.000Z' },
    { userId: 'p-2', joinedAt: '2026-12-10T10:00:00.000Z' },
  ],
});

export const makeHttp200Id = () => ({
  status: 200,
  data: { id: 'call-1' },
});

export const mockCallId = 'call-1';

export const makeCallPageInput = () => ({ items: [null], hasMore: 'sí' });

export const sampleData = {
  message: 'mensaje crudo',
  list: 'list',
  x: 'x',
  create: 'create',
  join: 'join',
} as const;
