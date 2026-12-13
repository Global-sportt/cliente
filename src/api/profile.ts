import { ApiError, request } from './client';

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
  headers: Record<string, string>;
  key: string;
  publicUrl: string;
  expiresAt: string;
  maxBytes: number;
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

export function presignAvatar(input: {
  contentType: string;
  sizeBytes: number;
}): Promise<AvatarUploadTicket> {
  return request<AvatarUploadTicket>('/me/uploads/avatar', {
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
  let response: Response;
  try {
    response = await fetch(ticket.uploadUrl, {
      method: ticket.method,
      headers: ticket.headers,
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
  return request<MyProfileSummary>('/me/profile', {
    method: 'PATCH',
    data: input,
  });
}

/**
 * Flujo completo de reemplazo de foto: firmar, subir y guardar la URL.
 * Devuelve la URL pública que la ficha de la sede mostrará.
 */
export async function replaceAvatar(file: File): Promise<string> {
  const problem = avatarFileProblem(file);
  if (problem) {
    throw new ApiError(400, {
      status: 400,
      code: 'AVATAR_FILE_INVALID',
      message: AVATAR_FILE_MESSAGES[problem],
    });
  }

  const ticket = await presignAvatar({
    contentType: file.type,
    sizeBytes: file.size,
  });
  await uploadAvatarFile(ticket, file);
  const profile = await updateMyProfile({ avatarUrl: ticket.publicUrl });
  return profile.avatarUrl ?? ticket.publicUrl;
}
