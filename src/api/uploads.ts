import { requestForCurrentSession } from './client';

/**
 * Carga de imágenes del panel contra el servicio de gestión.
 *
 * La API firma la subida (`POST /establishments/:id/uploads/images`) y decide
 * la ruta del objeto; el navegador solo hace el PUT y guarda el `publicUrl` que
 * devuelve el ticket. El tipo y el tamaño se validan antes de pedir la firma:
 * el servidor rechaza cualquier otra cosa y no queremos gastar una petición.
 */

export const SPACE_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type SpaceImageType = (typeof SPACE_IMAGE_TYPES)[number];

/** Mismo máximo que `MAX_DECLARED_BYTES` en `api-cu-gestion`. */
export const SPACE_IMAGE_MAX_BYTES = 20 * 1024 * 1024;

export const SPACE_IMAGE_ACCEPT = SPACE_IMAGE_TYPES.join(',');

export interface UploadTicket {
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
  key: string;
  publicUrl: string;
  expiresAt: string;
  maxBytes: number;
}

export interface PresignSpaceImageInput {
  spaceId: string;
  contentType: SpaceImageType;
  sizeBytes: number;
}

export type ImageValidation =
  | { ok: true; contentType: SpaceImageType; sizeBytes: number }
  | { ok: false; error: string };

/** Valida el archivo elegido antes de pedir la URL firmada. */
export function validateImageFile(file: {
  type: string;
  size: number;
}): ImageValidation {
  if (!SPACE_IMAGE_TYPES.includes(file.type as SpaceImageType)) {
    return {
      ok: false,
      error: 'Usa una imagen JPG, PNG o WebP.',
    };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'La imagen está vacía o no se pudo leer.' };
  }
  if (file.size > SPACE_IMAGE_MAX_BYTES) {
    return {
      ok: false,
      error: `La imagen supera ${SPACE_IMAGE_MAX_BYTES / (1024 * 1024)} MB.`,
    };
  }
  return {
    ok: true,
    contentType: file.type as SpaceImageType,
    sizeBytes: file.size,
  };
}

export function presignSpaceImage(
  establishmentId: string,
  input: PresignSpaceImageInput,
): Promise<UploadTicket> {
  return requestForCurrentSession<UploadTicket>(
    `/establishments/${encodeURIComponent(establishmentId)}/uploads/images`,
    {
      method: 'POST',
      data: { kind: 'space', ...input },
    },
  );
}

/**
 * PUT directo a la URL firmada. No pasa por el cliente del portal: la firma es
 * el permiso y cualquier cabecera extra (`Authorization`, `X-CSRF-Token`)
 * invalidaría la firma.
 */
export async function uploadToSignedUrl(
  ticket: UploadTicket,
  body: Blob,
): Promise<void> {
  const response = await fetch(ticket.uploadUrl, {
    method: ticket.method,
    headers: ticket.headers,
    body,
  });
  if (!response.ok) {
    throw new Error(
      `La carga de la imagen falló (${response.status}). Intenta de nuevo.`,
    );
  }
}

/** Firma, sube y devuelve la URL pública que se guarda en la cancha. */
export async function uploadSpaceImage(
  establishmentId: string,
  spaceId: string,
  file: File,
): Promise<string> {
  const validation = validateImageFile(file);
  if (!validation.ok) throw new Error(validation.error);

  const ticket = await presignSpaceImage(establishmentId, {
    spaceId,
    contentType: validation.contentType,
    sizeBytes: validation.sizeBytes,
  });
  await uploadToSignedUrl(ticket, file);
  return ticket.publicUrl;
}

/**
 * Firma una imagen del perfil de la sede (`kind = establishment`). El objeto
 * queda bajo `establishments/<id>/profile/` y la API exige
 * `establishment:update` sobre esa sede.
 */
export function presignEstablishmentImage(
  establishmentId: string,
  input: { contentType: SpaceImageType; sizeBytes: number },
): Promise<UploadTicket> {
  return requestForCurrentSession<UploadTicket>(
    `/establishments/${encodeURIComponent(establishmentId)}/uploads/images`,
    {
      method: 'POST',
      data: { kind: 'establishment', ...input },
    },
  );
}

/** Firma, sube y devuelve la URL pública del logo o banner de la sede. */
export async function uploadEstablishmentImage(
  establishmentId: string,
  file: File,
): Promise<string> {
  const validation = validateImageFile(file);
  if (!validation.ok) throw new Error(validation.error);

  const ticket = await presignEstablishmentImage(establishmentId, {
    contentType: validation.contentType,
    sizeBytes: validation.sizeBytes,
  });
  await uploadToSignedUrl(ticket, file);
  return ticket.publicUrl;
}
