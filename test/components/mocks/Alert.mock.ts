export const makeValidationError = () => ({
  status: 422,
  code: 'VALIDATION' as const,
  message: 'No se pudo guardar',
  trace_id: 'trace-123',
  details: { reasons: ['La cancha está ocupada.', 42, 'El pago falló.'] },
});

export const makeForbiddenError = () => ({
  status: 403,
  code: 'FORBIDDEN' as const,
  message: 'No tienes permisos para realizar esta acción.',
  trace_id: 'trace-403',
});
