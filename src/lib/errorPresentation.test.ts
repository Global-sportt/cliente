/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/client';
import {
  GENERIC_ERROR_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE,
  accessErrorMessage,
  apiMessage,
  presentError,
  transientErrorMessage,
} from './errorPresentation';

function apiError(
  status: number,
  code: string,
  message: string,
  extra: { details?: unknown; trace_id?: string } = {},
) {
  return new ApiError(status, { status, code, message, ...extra });
}

describe('errorPresentation', () => {
  it('presenta un ApiError con mensaje, motivos válidos y trace id', () => {
    const error = apiError(422, 'VALIDATION_ERROR', 'No se pudo guardar', {
      details: { reasons: ['La cancha está ocupada.', 42, 'El pago falló.'] },
      trace_id: 'trace-123',
    });

    expect(presentError(error)).toEqual({
      message: 'No se pudo guardar',
      reasons: ['La cancha está ocupada.', 'El pago falló.'],
      traceId: 'trace-123',
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  });

  it('usa el mensaje genérico si el ApiError viene sin texto', () => {
    expect(presentError(apiError(500, 'INTERNAL_ERROR', '')).message).toBe(
      GENERIC_ERROR_MESSAGE,
    );
  });

  it('acepta Error, string y valores inesperados sin filtrar su contenido', () => {
    expect(presentError(new Error('Fallo de red'))).toEqual({
      message: 'Fallo de red',
      reasons: [],
    });
    expect(presentError('Texto directo')).toEqual({
      message: 'Texto directo',
      reasons: [],
    });
    expect(presentError(() => 'no')).toEqual({
      message: UNEXPECTED_ERROR_MESSAGE,
      reasons: [],
    });
    expect(presentError(new Error(''))).toEqual({
      message: UNEXPECTED_ERROR_MESSAGE,
      reasons: [],
    });
  });

  it('traduce 401 y 403 de acceso sin confundirlos con el mensaje crudo', () => {
    expect(accessErrorMessage(apiError(401, 'X', 'raw'))).toMatch(/sesión expiró/i);
    expect(accessErrorMessage(apiError(403, 'TENANT_FORBIDDEN', 'raw'))).toMatch(
      /membresía activa/,
    );
    expect(accessErrorMessage(apiError(403, 'PERMISSION_DENIED', 'raw'))).toMatch(
      /tu rol no tiene permiso/i,
    );
    expect(accessErrorMessage(apiError(403, 'CAPABILITY_DENIED', 'raw'))).toMatch(
      /plan de esta sede no incluye/i,
    );
    expect(accessErrorMessage(new Error('x'))).toBeNull();
    expect(accessErrorMessage(apiError(500, 'X', 'm'))).toBeNull();
  });

  it('apiMessage prioriza copy de acceso y luego el mensaje del servidor', () => {
    expect(apiMessage(apiError(401, 'X', 'raw'))).not.toBe('raw');
    expect(apiMessage(apiError(404, 'NOT_FOUND', 'no existe'))).toBe('no existe');
    expect(apiMessage(apiError(404, 'NOT_FOUND', ''))).toBe(GENERIC_ERROR_MESSAGE);
    expect(apiMessage(new Error('fail'))).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('centraliza el copy de fallos transitorios y deja pasar el resto', () => {
    expect(transientErrorMessage(apiError(0, 'NETWORK_ERROR', 'm'))).toMatch(/conectar/);
    expect(transientErrorMessage(apiError(401, 'UNAUTHENTICATED', 'm'))).toMatch(
      /sesión expiró/i,
    );
    expect(transientErrorMessage(apiError(503, 'UNAVAILABLE', 'm'))).toMatch(
      /servidor no respondió/,
    );
    expect(transientErrorMessage(apiError(403, 'PERMISSION_DENIED', 'm'))).toBeNull();
    expect(transientErrorMessage(new Error('x'))).toBeNull();
  });
});
