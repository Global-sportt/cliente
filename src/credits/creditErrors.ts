import { ApiError } from '../api/client';
import { apiMessage } from '../api/establishments';

/**
 * Mensaje accionable para el formulario: los errores de red/API pasan por el
 * normalizador del portal; los fallos locales (validación, cuota) conservan su
 * texto para no ocultar la causa.
 */
export function creditErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return apiMessage(error);
  if (error instanceof Error && error.message) return error.message;
  return 'No pudimos completar la solicitud.';
}
