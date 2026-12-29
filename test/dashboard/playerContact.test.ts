import {
  makeResolvePlayerPhone,
  makeResolvePlayerPhone2,
  makeResolvePlayerPhone3,
  makeResolvePlayerPhone4,
} from './mocks/playerContact.mock';
import { describe, expect, it } from 'vitest';
import { resolvePlayerPhone } from '../../src/dashboard/playerContact';

describe('resolvePlayerPhone', () => {
  it('resuelve el teléfono del cliente por playerId', () => {
    const phone = resolvePlayerPhone(
      makeResolvePlayerPhone(),
      makeResolvePlayerPhone2(),
    );
    expect(phone).toBe('3001234567');
  });

  it('devuelve null sin reserva o sin coincidencia en clientes', () => {
    expect(resolvePlayerPhone(undefined, [])).toBeNull();
    expect(
      resolvePlayerPhone(makeResolvePlayerPhone3(), []),
    ).toBeNull();
  });

  it('ignora teléfonos en blanco', () => {
    expect(
      resolvePlayerPhone(
        makeResolvePlayerPhone(),
        makeResolvePlayerPhone4(),
      ),
    ).toBeNull();
  });
});