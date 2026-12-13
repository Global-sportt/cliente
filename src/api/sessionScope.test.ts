import { describe, expect, it } from 'vitest';
import { ApiError } from './client';
import { assertSessionOwner, sessionOwner } from './sessionScope';

describe('sesión dueña de una operación', () => {
  it('normaliza la identidad publicada: sin usuario es `null`', () => {
    expect(sessionOwner('user-1')).toBe('user-1');
    expect(sessionOwner(null)).toBeNull();
    expect(sessionOwner(undefined)).toBeNull();
  });

  it('deja pasar los pasos tardíos de la misma sesión', () => {
    expect(() => assertSessionOwner('user-1', 'user-1')).not.toThrow();
    // Sin proveedor (tests, previsualización) la identidad es `null` en ambos
    // lados: no hay sesión que comparar y no se bloquea el guardado.
    expect(() => assertSessionOwner(null, null)).not.toThrow();
    expect(() => assertSessionOwner(null, undefined)).not.toThrow();
  });

  it('aborta con SESSION_CHANGED si el paso tardío es de otra cuenta', () => {
    let error: unknown = null;
    try {
      assertSessionOwner('user-1', 'user-2');
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
    expect((error as ApiError).code).toBe('SESSION_CHANGED');
    expect((error as ApiError).message).toMatch(/sesión cambió/i);
  });

  it('también aborta si la sesión se cerró durante la operación', () => {
    expect(() => assertSessionOwner('user-1', null)).toThrowError();
    expect(() => assertSessionOwner('user-1', undefined)).toThrowError();
  });
});
