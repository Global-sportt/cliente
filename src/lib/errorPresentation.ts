import { ApiError } from '../api/client';

/**
 * Presentación centralizada de errores para todo el portal.
 *
 * Aquí vive la única traducción de un fallo a texto visible: `Alert`, los
 * formularios y los módulos de dominio consumen estas funciones en vez de
 * repetir `instanceof ApiError`, `details.reasons` o el mensaje genérico.
 */

export interface ErrorPresentation {
  /** Texto principal para la persona. */
  message: string;
  /** Motivos estructurados que acompañan al mensaje (p. ej. validación). */
  reasons: string[];
  /** Código de soporte para compartir con quien opera la plataforma. */
  traceId?: string;
  status?: number;
  code?: string;
}

export const GENERIC_ERROR_MESSAGE = 'No pudimos completar la solicitud.';
export const UNEXPECTED_ERROR_MESSAGE =
  'Ocurrió un error inesperado. Intenta de nuevo.';
export const SESSION_EXPIRED_MESSAGE =
  'Tu sesión expiró. Vuelve a iniciar sesión para continuar.';

function reasonsFrom(details: unknown): string[] {
  if (
    details &&
    typeof details === 'object' &&
    'reasons' in details &&
    Array.isArray((details as { reasons?: unknown }).reasons)
  ) {
    return (details as { reasons: unknown[] }).reasons.filter(
      (value): value is string => typeof value === 'string',
    );
  }
  return [];
}

/**
 * Copy para las fallas de autorización que puede vivir un operador de sede.
 * `CAPABILITY_DENIED` es un límite del plan contratado, no de la persona:
 * confundirlo con un permiso hacía que un dueño pidiera acceso a sí mismo.
 * Cualquier otro error conserva el mensaje del servidor.
 */
export function accessErrorMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 401) {
    return SESSION_EXPIRED_MESSAGE;
  }
  if (error.status === 403) {
    switch (error.code) {
      case 'CAPABILITY_DENIED':
        return 'El plan de esta sede no incluye esta función. Mejora el plan para usarla.';
      case 'TENANT_FORBIDDEN':
        return 'No tienes una membresía activa en esta sede.';
      case 'PERMISSION_DENIED':
      case 'FORBIDDEN':
        return 'Tu rol no tiene permiso para esta acción. Si crees que es un error, pide que revisen tus permisos en la sede.';
      default:
        return null;
    }
  }
  return null;
}

/**
 * Mensaje corto para flujos que no usan `Alert` (toasts, `<p>` de error).
 * Conserva el contrato histórico: primero copy de acceso y luego el mensaje
 * del servidor.
 */
export function apiMessage(error: unknown): string {
  return (
    accessErrorMessage(error) ??
    (error instanceof ApiError
      ? error.message || GENERIC_ERROR_MESSAGE
      : GENERIC_ERROR_MESSAGE)
  );
}

/**
 * Vista completa del error para `Alert`: mensaje, motivos y trace id.
 * Un valor inesperado (función, objeto sin forma) nunca filtra su contenido.
 */
export function presentError(error: unknown): ErrorPresentation {
  if (error instanceof ApiError) {
    return {
      message: error.message || GENERIC_ERROR_MESSAGE,
      reasons: reasonsFrom(error.problem.details),
      traceId: error.problem.trace_id,
      status: error.status,
      code: error.code,
    };
  }
  if (error instanceof Error) {
    return {
      message: error.message || UNEXPECTED_ERROR_MESSAGE,
      reasons: [],
    };
  }
  if (typeof error === 'string') {
    return { message: error || UNEXPECTED_ERROR_MESSAGE, reasons: [] };
  }
  return { message: UNEXPECTED_ERROR_MESSAGE, reasons: [] };
}

/**
 * Copy común para fallos transitorios del API (red, sesión vencida, 5xx).
 * Devuelve `null` cuando el error no es transitorio para que cada dominio
 * aplique su propio texto. Evita que un 5xx muestre "Internal Server Error".
 */
export function transientErrorMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  if (error.status === 0) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';
  }
  if (error.status === 401) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  }
  if (error.status >= 500) {
    return 'El servidor no respondió correctamente. Intenta de nuevo en unos minutos.';
  }
  return null;
}
