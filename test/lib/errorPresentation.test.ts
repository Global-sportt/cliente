/** @vitest-environment jsdom */
import { sampleData, apiError, makeApiError } from './mocks/errorPresentation.mock';
import { describe, expect, it } from 'vitest';

import {
  GENERIC_ERROR_MESSAGE,
  UNEXPECTED_ERROR_MESSAGE,
  accessErrorMessage,
  apiMessage,
  presentError,
  transientErrorMessage,
} from '../../src/lib/errorPresentation';

describe('errorPresentation', () => {
  it('presenta un ApiError con mensaje, motivos válidos y trace id', () => {
    const error = apiError(sampleData.apiErrorValue, sampleData.validationError, sampleData.noSePudoGuardar, makeApiError());

    expect(presentError(error)).toEqual({
      message: 'No se pudo guardar',
      reasons: ['La cancha está ocupada.', 'El pago falló.'],
      traceId: 'trace-123',
      status: 422,
      code: 'VALIDATION_ERROR',
    });
  });

  it('usa el mensaje genérico si el ApiError viene sin texto', () => {
    expect(presentError(apiError(sampleData.apiErrorValue2, sampleData.internalError, sampleData.emptyText)).message).toBe(
      GENERIC_ERROR_MESSAGE,
    );
  });

  it('acepta Error, string y valores inesperados sin filtrar su contenido', () => {
    expect(presentError(new Error('Fallo de red'))).toEqual({
      message: 'Fallo de red',
      reasons: [],
    });
    expect(presentError(sampleData.textoDirecto)).toEqual({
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
    expect(accessErrorMessage(apiError(sampleData.apiErrorValue3, sampleData.x, sampleData.raw))).toMatch(/sesión expiró/i);
    expect(accessErrorMessage(apiError(sampleData.apiErrorValue4, sampleData.tenantForbidden, sampleData.raw))).toMatch(
      /membresía activa/,
    );
    expect(accessErrorMessage(apiError(sampleData.apiErrorValue4, sampleData.permissionDenied, sampleData.raw))).toMatch(
      /tu rol no tiene permiso/i,
    );
    expect(accessErrorMessage(apiError(sampleData.apiErrorValue4, sampleData.capabilityDenied, sampleData.raw))).toMatch(
      /plan de esta sede no incluye/i,
    );
    expect(accessErrorMessage(new Error('x'))).toBeNull();
    expect(accessErrorMessage(apiError(sampleData.apiErrorValue2, sampleData.x, sampleData.m))).toBeNull();
  });

  it('apiMessage prioriza copy de acceso y luego el mensaje del servidor', () => {
    expect(apiMessage(apiError(sampleData.apiErrorValue3, sampleData.x, sampleData.raw))).not.toBe('raw');
    expect(apiMessage(apiError(sampleData.apiErrorValue5, sampleData.notFound, sampleData.noExiste))).toBe('no existe');
    expect(apiMessage(apiError(sampleData.apiErrorValue5, sampleData.notFound, sampleData.emptyText))).toBe(GENERIC_ERROR_MESSAGE);
    expect(apiMessage(new Error('fail'))).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('centraliza el copy de fallos transitorios y deja pasar el resto', () => {
    expect(transientErrorMessage(apiError(sampleData.zero, sampleData.networkError, sampleData.m))).toMatch(/conectar/);
    expect(transientErrorMessage(apiError(sampleData.apiErrorValue3, sampleData.unauthenticated, sampleData.m))).toMatch(
      /sesión expiró/i,
    );
    expect(transientErrorMessage(apiError(sampleData.apiErrorValue6, sampleData.unavailable, sampleData.m))).toMatch(
      /servidor no respondió/,
    );
    expect(transientErrorMessage(apiError(sampleData.apiErrorValue4, sampleData.permissionDenied, sampleData.m))).toBeNull();
    expect(transientErrorMessage(new Error('x'))).toBeNull();
  });
});
