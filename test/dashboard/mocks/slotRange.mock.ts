import type { AvailabilitySlot } from '../../../src/api/establishments';

function slot(
  startsAt: string,
  minutes = 60,
  patch: Partial<AvailabilitySlot> = {},
): AvailabilitySlot {
  const end = new Date(Date.parse(startsAt) + minutes * 60_000);
  return {
    startsAt,
    endsAt: end.toISOString().replace('.000Z', '.000Z'),
    priceMinor: '4500000',
    currency: 'COP',
    available: true,
    ...patch,
  };
}

export const grid: AvailabilitySlot[] = [
  slot('2026-12-05T15:00:00.000Z'),
  slot('2026-12-05T16:00:00.000Z'),
  slot('2026-12-05T17:00:00.000Z'),
];

export const makeSelectSlots = () => (['2026-12-05T16:00:00.000Z']);

export const makeSelectSlots2 = () => ([
  '2026-12-05T15:00:00.000Z',
  '2026-12-05T16:00:00.000Z',
]);

export const makeSelectSlots3 = () => ([
  '2026-12-05T16:00:00.000Z',
  '2026-12-05T15:00:00.000Z',
]);

export const makeSelectSlots4 = () => ([
  '2026-12-05T15:00:00.000Z',
  '2026-12-05T17:00:00.000Z',
]);

export const makeBuffered = () => ([
  slot('2026-12-05T15:00:00.000Z', 50),
  slot('2026-12-05T16:00:00.000Z', 50),
]);

export const makeTaken = () => ([
  slot('2026-12-05T15:00:00.000Z', 60, { available: false }),
  slot('2026-12-05T16:00:00.000Z'),
]);

export const makeSelectSlots5 = () => (['2026-12-05T15:00:00.000Z']);

export const makeSelectSlots6 = () => (['2026-12-05T20:00:00.000Z']);

export const makeMixed = () => ([
  slot('2026-12-05T15:00:00.000Z'),
  slot('2026-12-05T16:00:00.000Z', 60, { currency: 'USD' as const }),
]);

export const makeOcupada = () => ({ startsAt: '2026-12-05T17:00:00.000Z', available: false });

export const makeCases = () => ([
  [120, '2 h'],
  [90, '1 h 30 min'],
  [45, '45 min'],
  [0, ''],
] as const);
