import { ApiError } from '../../../src/api/client';

export function apiError(
  status: number,
  code: string,
  message: string,
  extra: { details?: unknown; trace_id?: string } = {},
) {
  return new ApiError(status, { status, code, message, ...extra });
}

export const makeApiError = () => ({
  details: { reasons: ['La cancha está ocupada.', 42, 'El pago falló.'] },
  trace_id: 'trace-123',
});

export const sampleData = {
  apiErrorValue: 422,
  validationError: 'VALIDATION_ERROR',
  noSePudoGuardar: 'No se pudo guardar',
  apiErrorValue2: 500,
  internalError: 'INTERNAL_ERROR',
  emptyText: '',
  textoDirecto: 'Texto directo',
  apiErrorValue3: 401,
  x: 'X',
  raw: 'raw',
  apiErrorValue4: 403,
  tenantForbidden: 'TENANT_FORBIDDEN',
  permissionDenied: 'PERMISSION_DENIED',
  capabilityDenied: 'CAPABILITY_DENIED',
  m: 'm',
  apiErrorValue5: 404,
  notFound: 'NOT_FOUND',
  noExiste: 'no existe',
  zero: 0,
  networkError: 'NETWORK_ERROR',
  unauthenticated: 'UNAUTHENTICATED',
  apiErrorValue6: 503,
  unavailable: 'UNAVAILABLE',
} as const;
