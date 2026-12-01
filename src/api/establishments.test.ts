import { describe, expect, it } from 'vitest';
import { ApiError } from './client';
import { accessErrorMessage, apiMessage } from './establishments';

describe('accessErrorMessage', () => {
  it('mapea 401 y 403 de tenant', () => {
    expect(
      accessErrorMessage(new ApiError(401, { status: 401, code: 'X', message: 'm' })),
    ).toMatch(/sesión expiró/i);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'TENANT_FORBIDDEN',
          message: 'm',
        }),
      ),
    ).toMatch(/membresía activa/);
    expect(
      accessErrorMessage(
        new ApiError(403, {
          status: 403,
          code: 'PERMISSION_DENIED',
          message: 'm',
        }),
      ),
    ).toMatch(/no tiene permiso/i);
  });

  it('devuelve null para otros errores', () => {
    expect(accessErrorMessage(new Error('x'))).toBeNull();
    expect(accessErrorMessage(new ApiError(500, { status: 500, code: 'X', message: 'm' }))).toBeNull();
  });
});

describe('apiMessage', () => {
  it('prioriza copy de acceso y luego el mensaje del servidor', () => {
    expect(
      apiMessage(new ApiError(401, { status: 401, code: 'X', message: 'raw' })),
    ).not.toBe('raw');
    expect(
      apiMessage(new ApiError(404, { status: 404, code: 'X', message: 'no existe' })),
    ).toBe('no existe');
    expect(apiMessage(new Error('fail'))).toMatch(/No pudimos completar/);
  });
});