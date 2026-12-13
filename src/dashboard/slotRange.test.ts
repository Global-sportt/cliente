import { describe, expect, it } from 'vitest';
import type { AvailabilitySlot } from '../api/establishments';
import { formatDuration, selectSlots, slotsCovering, toggleSlotChoice } from './slotRange';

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

/** Grilla 15–16, 16–17, 17–18 (consecutivas, sin buffer). */
const grid: AvailabilitySlot[] = [
  slot('2026-12-05T15:00:00.000Z'),
  slot('2026-12-05T16:00:00.000Z'),
  slot('2026-12-05T17:00:00.000Z'),
];

describe('selectSlots', () => {
  it('sin selección no hay reserva', () => {
    expect(selectSlots(grid, [])).toEqual({ kind: 'empty' });
  });

  it('una franja suelta es un rango de una franja', () => {
    const selection = selectSlots(grid, ['2026-12-05T16:00:00.000Z']);

    expect(selection.kind).toBe('range');
    if (selection.kind !== 'range') return;
    expect(selection.range.startsAt).toBe('2026-12-05T16:00:00.000Z');
    expect(selection.range.endsAt).toBe('2026-12-05T17:00:00.000Z');
    expect(selection.range.durationMinutes).toBe(60);
    expect(selection.range.priceMinor).toBe('4500000');
  });

  it('15–17 consecutivas es un solo rango con la suma del servidor', () => {
    const selection = selectSlots(grid, [
      '2026-12-05T15:00:00.000Z',
      '2026-12-05T16:00:00.000Z',
    ]);

    expect(selection.kind).toBe('range');
    if (selection.kind !== 'range') return;
    expect(selection.range).toMatchObject({
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T17:00:00.000Z',
      durationMinutes: 120,
      priceMinor: '9000000',
      currency: 'COP',
    });
    expect(selection.range.slots).toHaveLength(2);
  });

  it('tres franjas consecutivas suman las tres', () => {
    const selection = selectSlots(
      grid,
      grid.map((item) => item.startsAt),
    );

    expect(selection.kind).toBe('range');
    if (selection.kind !== 'range') return;
    expect(selection.range.durationMinutes).toBe(180);
    expect(selection.range.priceMinor).toBe('13500000');
  });

  it('el orden de los clics no importa', () => {
    const selection = selectSlots(grid, [
      '2026-12-05T16:00:00.000Z',
      '2026-12-05T15:00:00.000Z',
    ]);

    expect(selection.kind).toBe('range');
    if (selection.kind !== 'range') return;
    expect(selection.range.startsAt).toBe('2026-12-05T15:00:00.000Z');
    expect(selection.range.endsAt).toBe('2026-12-05T17:00:00.000Z');
  });

  it('franjas con hueco no son un rango: se reservan por separado', () => {
    const selection = selectSlots(grid, [
      '2026-12-05T15:00:00.000Z',
      '2026-12-05T17:00:00.000Z',
    ]);

    expect(selection.kind).toBe('separate');
    if (selection.kind !== 'separate') return;
    expect(selection.slots.map((item) => item.startsAt)).toEqual([
      '2026-12-05T15:00:00.000Z',
      '2026-12-05T17:00:00.000Z',
    ]);
  });

  it('mide la consecutividad por posición, no por reloj (buffer de la cancha)', () => {
    // Con 10 minutos de buffer las franjas no se tocan en el reloj, pero son
    // consecutivas en la grilla y la API las acepta como un rango.
    const buffered: AvailabilitySlot[] = [
      slot('2026-12-05T15:00:00.000Z', 50),
      slot('2026-12-05T16:00:00.000Z', 50),
    ];

    const selection = selectSlots(buffered, buffered.map((item) => item.startsAt));

    expect(selection.kind).toBe('range');
    if (selection.kind !== 'range') return;
    expect(selection.range).toMatchObject({
      startsAt: '2026-12-05T15:00:00.000Z',
      endsAt: '2026-12-05T16:50:00.000Z',
      durationMinutes: 110,
    });
  });

  it('una franja que ya no está libre bloquea el envío', () => {
    const taken = [
      slot('2026-12-05T15:00:00.000Z', 60, { available: false }),
      slot('2026-12-05T16:00:00.000Z'),
    ];

    expect(selectSlots(taken, ['2026-12-05T15:00:00.000Z'])).toEqual({
      kind: 'blocked',
      startsAt: ['2026-12-05T15:00:00.000Z'],
    });
  });

  it('una franja que desapareció de la grilla también bloquea', () => {
    expect(selectSlots(grid, ['2026-12-05T20:00:00.000Z'])).toEqual({
      kind: 'blocked',
      startsAt: ['2026-12-05T20:00:00.000Z'],
    });
  });

  it('no suma monedas distintas', () => {
    const mixed = [
      slot('2026-12-05T15:00:00.000Z'),
      slot('2026-12-05T16:00:00.000Z', 60, { currency: 'USD' }),
    ];

    expect(
      selectSlots(mixed, mixed.map((item) => item.startsAt)).kind,
    ).toBe('mixed-currency');
  });
});

describe('toggleSlotChoice', () => {
  it('suma y quita una franja libre', () => {
    const libre = grid[0]!;
    expect(toggleSlotChoice([], libre)).toEqual([libre.startsAt]);
    expect(toggleSlotChoice([libre.startsAt], libre)).toEqual([]);
  });

  it('quita una franja elegida que ya está ocupada', () => {
    const ocupada = grid[2]!;
    expect(toggleSlotChoice([ocupada.startsAt], { ...ocupada, available: false })).toEqual(
      [],
    );
  });

  it('nunca suma una franja ocupada', () => {
    const ocupada = { startsAt: '2026-12-05T17:00:00.000Z', available: false };
    expect(toggleSlotChoice(['2026-12-05T15:00:00.000Z'], ocupada)).toEqual([
      '2026-12-05T15:00:00.000Z',
    ]);
    expect(toggleSlotChoice([], ocupada)).toEqual([]);
  });
});

describe('slotsCovering', () => {
  it('encuentra las franjas de una alternativa del servidor', () => {
    const covered = slotsCovering(grid, grid[0]!.startsAt, grid[1]!.endsAt);

    expect(covered.map((item) => item.startsAt)).toEqual([
      '2026-12-05T15:00:00.000Z',
      '2026-12-05T16:00:00.000Z',
    ]);
  });

  it('un rango invertido no cubre nada', () => {
    expect(slotsCovering(grid, grid[1]!.endsAt, grid[0]!.startsAt)).toEqual([]);
  });
});

describe('formatDuration', () => {
  it.each([
    [120, '2 h'],
    [90, '1 h 30 min'],
    [45, '45 min'],
    [0, ''],
  ])('%i minutos → %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});
