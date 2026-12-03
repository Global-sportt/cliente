import { describe, expect, it } from 'vitest';
import { resolvePlayerPhone } from './playerContact';

describe('resolvePlayerPhone', () => {
  it('resuelve el teléfono del cliente por playerId', () => {
    const phone = resolvePlayerPhone(
      { id: 'b1', playerId: 'user-a' },
      [
        {
          id: 'user-a',
          displayName: 'Ana',
          email: 'a@test.com',
          phone: '3001234567',
          bookingsCount: 1,
          lastBookingAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    );
    expect(phone).toBe('3001234567');
  });

  it('devuelve null sin reserva o sin coincidencia en clientes', () => {
    expect(resolvePlayerPhone(undefined, [])).toBeNull();
    expect(
      resolvePlayerPhone({ id: 'b1', playerId: 'user-x' }, []),
    ).toBeNull();
  });

  it('ignora teléfonos en blanco', () => {
    expect(
      resolvePlayerPhone(
        { id: 'b1', playerId: 'user-a' },
        [
          {
            id: 'user-a',
            displayName: null,
            email: 'a@test.com',
            phone: '   ',
            bookingsCount: 1,
            lastBookingAt: '2026-01-01T00:00:00.000Z',
          },
        ],
      ),
    ).toBeNull();
  });
});