import { ApiError, requestForCurrentSession } from './client';
import { assertSessionScope, currentSessionScope } from './sessionScope';
import { uploadBodyMismatch, signedUploadHeaders } from './uploads';

/**
 * Perfil propio del cliente (mtuf): fecha de nacimiento y foto.
 *
 * El contrato vive en `api-cu-cuentas`: `POST /me/uploads/avatar` firma la
 * carga (la key queda en `users/<userId>/avatar/`), el archivo viaja directo al
 * almacenamiento con un `PUT` que **no** lleva la sesión del portal, y
 * `PATCH /me/profile` guarda `birthDate` y/o `avatarUrl`. La sede solo consulta
 * esos datos: el operador nunca edita la foto ni la edad del cliente.
 */

/** Respuesta de `POST /me/uploads/avatar`. */
export interface AvatarUploadTicket {
  uploadUrl: string;
  method: 'PUT';
  /**
   * Cabeceras a reenviar. La API firma `content-length` con `sizeBytes` y lo
   * devuelve aquí; el navegador lo recalcula del cuerpo real y la cabecera no
   * se puede fijar desde JavaScript (`signedUploadHeaders` la quita).
   */
  headers: Record<string, string>;
  key: string;
  publicUrl: string;
  expiresAt: string;
  maxBytes: number;
  /**
   * Tamaño con el que se firmó la subida, si la API lo envía como campo aparte.
   * El contrato real lo firma en `headers['Content-Length']`; `signedUploadSize`
   * lee las dos formas.
   */
  sizeBytes?: number;
}

/** Respuesta de `PATCH /me/profile`. */
export interface MyProfileSummary {
  userId: string;
  displayName: string | null;
  birthDate: string | null;
  avatarUrl: string | null;
  phone: string | null;
}

/** Tipos que anuncia el contrato de imágenes del portal. */
export const AVATAR_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Tope de la API (`PresignAvatarUploadDto`): 20 MiB declarados por el cliente. */
export const AVATAR_MAX_BYTES = 20 * 1024 * 1024;

export type AvatarFileProblem = 'empty' | 'type' | 'size';

export const AVATAR_FILE_MESSAGES: Record<AvatarFileProblem, string> = {
  empty: 'El archivo está vacío. Elige otra imagen.',
  type: 'Usa una imagen PNG, JPG o WebP.',
  size: 'La imagen supera los 20 MB. Elige una más liviana.',
};

/** Valida el archivo antes de pedir la URL firmada; `null` cuando sirve. */
export function avatarFileProblem(file: {
  type: string;
  size: number;
}): AvatarFileProblem | null {
  if (file.size <= 0) return 'empty';
  if (!(AVATAR_CONTENT_TYPES as readonly string[]).includes(file.type)) {
    return 'type';
  }
  if (file.size > AVATAR_MAX_BYTES) return 'size';
  return null;
}

/**
 * Edad mínima que exige `parseBirthDate` en la API (`PROFILE_MIN_AGE_YEARS`):
 * el cliente la replica para no mandar un PATCH que la API va a rechazar.
 */
export const BIRTH_DATE_MIN_AGE_YEARS = 13;

export type BirthDateProblem = 'missing' | 'format' | 'invalid' | 'future' | 'age';

export const BIRTH_DATE_MESSAGES: Record<BirthDateProblem, string> = {
  missing: 'Elige tu fecha de nacimiento.',
  format: 'Usa el formato AAAA-MM-DD.',
  invalid: 'Elige una fecha válida.',
  future: 'La fecha debe ser anterior a hoy.',
  age: `Debes tener al menos ${BIRTH_DATE_MIN_AGE_YEARS} años.`,
};

/**
 * Valida la fecha antes de mandarla, con las mismas reglas que
 * `UpdateMyProfileDto` + `parseBirthDate`: `YYYY-MM-DD`, fecha de calendario
 * real, estrictamente pasada y edad mínima cumplida. `now` se inyecta para
 * que la prueba no dependa del día en que corre.
 */
export function birthDateProblem(
  value: string,
  now: Date = new Date(),
): BirthDateProblem | null {
  const trimmed = value.trim();
  if (!trimmed) return 'missing';

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return 'format';

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return 'invalid';
  }

  const todayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  );
  if (date.getTime() >= todayUtc) return 'future';

  let age = now.getUTCFullYear() - year;
  const monthDiff = now.getUTCMonth() - (month - 1);
  const dayDiff = now.getUTCDate() - day;
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) age -= 1;
  if (age < BIRTH_DATE_MIN_AGE_YEARS) return 'age';

  return null;
}

export function presignAvatar(input: {
  contentType: string;
  sizeBytes: number;
}): Promise<AvatarUploadTicket> {
  return requestForCurrentSession<AvatarUploadTicket>('/me/uploads/avatar', {
    method: 'POST',
    data: input,
  });
}

/**
 * Sube el archivo a la URL firmada.
 *
 * Va con `fetch` y no con el cliente del portal a propósito: el destino es el
 * almacenamiento, así que no debe recibir cookies de sesión, `Authorization`
 * ni el token CSRF. Un fallo aquí no es un error de la API del portal, pero se
 * expone como `ApiError` para que la UI muestre un solo tipo de problema.
 */
export async function uploadAvatarFile(
  ticket: AvatarUploadTicket,
  file: Blob,
): Promise<void> {
  const mismatch = uploadBodyMismatch(ticket, file);
  if (mismatch) {
    throw new ApiError(400, {
      status: 400,
      code: 'AVATAR_FILE_INVALID',
      message: mismatch,
    });
  }

  let response: Response;
  try {
    response = await fetch(ticket.uploadUrl, {
      method: ticket.method,
      headers: signedUploadHeaders(ticket.headers),
      body: file,
    });
  } catch {
    throw new ApiError(0, {
      status: 0,
      code: 'AVATAR_UPLOAD_FAILED',
      message: 'No pudimos subir la foto. Revisa tu conexión e intenta de nuevo.',
    });
  }

  if (!response.ok) {
    throw new ApiError(response.status, {
      status: response.status,
      code: 'AVATAR_UPLOAD_FAILED',
      message: 'No pudimos subir la foto. Intenta de nuevo.',
    });
  }
}

export function updateMyProfile(input: {
  birthDate?: string | null;
  avatarUrl?: string | null;
}): Promise<MyProfileSummary> {
  return requestForCurrentSession<MyProfileSummary>('/me/profile', {
    method: 'PATCH',
    data: input,
  });
}

/**
 * Flujo completo de reemplazo de foto: firmar, subir y guardar la URL.
 * Devuelve la URL pública que la ficha de la sede mostrará.
 *
 * La firma y el PATCH pasan por el cliente del portal, pero el PUT al
 * almacenamiento no: entre esos pasos la sesión puede cambiar. La operación se
 * ata a la versión vigente antes de pedir la firma y la vuelve a comprobar
 * antes de subir, después del PUT (antes del PATCH) y al recibir la respuesta,
 * para no guardar ni adoptar la foto de otra cuenta.
 */
export async function replaceAvatar(file: File): Promise<string> {
  const startedBy = currentSessionScope();

  const problem = avatarFileProblem(file);
  if (problem) {
    throw new ApiError(400, {
      status: 400,
      code: 'AVATAR_FILE_INVALID',
      message: AVATAR_FILE_MESSAGES[problem],
    });
  }

  assertSessionScope(startedBy);
  const ticket = await presignAvatar({
    contentType: file.type,
    sizeBytes: file.size,
  });
  assertSessionScope(startedBy);
  await uploadAvatarFile(ticket, file);
  assertSessionScope(startedBy);
  const profile = await updateMyProfile({ avatarUrl: ticket.publicUrl });
  assertSessionScope(startedBy);
  return profile.avatarUrl ?? ticket.publicUrl;
}
