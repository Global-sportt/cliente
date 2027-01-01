import {
  assertSessionScope,
  currentSessionScope,
} from './sessionScope';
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

/**
 * Banner de Marketing: la API solo admite JPEG o PNG (WebP queda fuera) y
 * hasta 5 000 000 bytes (límite de imagen de WhatsApp). Se valida aquí para no
 * gastar la firma en un archivo que el servidor va a rechazar.
 */
export const MARKETING_BANNER_TYPES = ['image/jpeg', 'image/png'] as const;
export type MarketingBannerType = (typeof MARKETING_BANNER_TYPES)[number];
export const MARKETING_BANNER_MAX_BYTES = 5_000_000;
export const MARKETING_BANNER_ACCEPT = MARKETING_BANNER_TYPES.join(',');

export interface UploadTicket {
  uploadUrl: string;
  method: 'PUT';
  /**
   * Cabeceras que el navegador debe reenviar. La API firma `content-length`
   * con el tamaño declarado y lo devuelve aquí, pero es una cabecera prohibida
   * en JavaScript: la calcula el navegador con el cuerpo real, así que
   * `signedUploadHeaders` la quita antes del PUT.
   */
  headers: Record<string, string>;
  key: string;
  publicUrl: string;
  expiresAt: string;
  maxBytes: number;
  /**
   * Tamaño con el que se firmó la URL, si la API lo envía como campo aparte.
   * Los tickets reales no lo traen: el dato vive en la cabecera
   * `Content-Length`, y `signedUploadSize` lee las dos formas.
   */
  sizeBytes?: number;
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

/** Valida el banner de Marketing antes de pedir la URL firmada. */
export function validateMarketingBannerFile(file: {
  type: string;
  size: number;
}): ImageValidation {
  if (!MARKETING_BANNER_TYPES.includes(file.type as MarketingBannerType)) {
    return { ok: false, error: 'Usa una imagen JPG o PNG.' };
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: 'La imagen está vacía o no se pudo leer.' };
  }
  if (file.size > MARKETING_BANNER_MAX_BYTES) {
    return { ok: false, error: 'La imagen supera 5 MB.' };
  }
  return {
    ok: true,
    contentType: file.type as MarketingBannerType,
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
 * El tamaño va firmado (`content-length`): si el cuerpo no pesa exactamente lo
 * que se declaró al pedir la firma, el almacenamiento rechaza el PUT. Se
 * comprueba antes de enviarlo para no gastar la subida y para no confundir un
 * 403 de firma con un problema de permisos.
 *
 * Devuelve el mensaje para la persona o `null` si el cuerpo coincide. Un ticket
 * sin tamaño firmado (API anterior) no se puede comprobar y no se bloquea.
 */
export function uploadBodyMismatch(
  ticket: { sizeBytes?: number; headers?: Record<string, string> },
  body: { size: number },
): string | null {
  const signed = signedUploadSize(ticket);
  if (signed === null) return null;
  if (body.size === signed) return null;
  return 'La imagen cambió de tamaño desde que se preparó la subida. Vuelve a elegirla.';
}

/**
 * Tamaño exacto con el que se firmó la URL.
 *
 * La API no devuelve un campo `sizeBytes`: firma `content-length` con el
 * tamaño declarado y lo reenvía en `headers` (ver `uploads.service.ts` de
 * `api-cu-cuentas`, `expect(ticket.headers['Content-Length']).toBe('1024')`).
 * Se aceptan las dos formas para no atarse a una en concreto.
 */
export function signedUploadSize(ticket: {
  sizeBytes?: number;
  headers?: Record<string, string>;
}): number | null {
  if (typeof ticket.sizeBytes === 'number' && Number.isFinite(ticket.sizeBytes)) {
    return ticket.sizeBytes;
  }
  const header = Object.entries(ticket.headers ?? {}).find(
    ([name]) => name.toLowerCase() === 'content-length',
  );
  if (!header) return null;
  const parsed = Number(header[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Cabeceras del PUT sin `content-length`: es una cabecera prohibida para
 * `fetch` y la calcula el navegador con el cuerpo real, que es justo lo que la
 * firma valida. Mandarla a mano no funciona.
 */
export function signedUploadHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers).filter(
      ([name]) => name.toLowerCase() !== 'content-length',
    ),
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
  const mismatch = uploadBodyMismatch(ticket, body);
  if (mismatch) throw new Error(mismatch);
  const response = await fetch(ticket.uploadUrl, {
    method: ticket.method,
    headers: signedUploadHeaders(ticket.headers),
    body,
  });
  if (!response.ok) {
    throw new Error(
      `La carga de la imagen falló (${response.status}). Intenta de nuevo.`,
    );
  }
}

/**
 * Firma, sube y devuelve la URL pública que se guarda en la cancha.
 *
 * Se ata a la sesión que abre la subida: el PUT firmado no pasa por el cliente
 * del portal, así que una carga iniciada por A que termina tras entrar B
 * devolvería a quien llamó una URL que ya no le pertenece. En ese caso se
 * descarta con `SESSION_CHANGED` en vez de entregarla.
 */
export async function uploadSpaceImage(
  establishmentId: string,
  spaceId: string,
  file: File,
): Promise<string> {
  const startedBy = currentSessionScope();
  const validation = validateImageFile(file);
  if (!validation.ok) throw new Error(validation.error);

  const ticket = await presignSpaceImage(establishmentId, {
    spaceId,
    contentType: validation.contentType,
    sizeBytes: validation.sizeBytes,
  });
  assertSessionScope(startedBy);
  await uploadToSignedUrl(ticket, file);
  assertSessionScope(startedBy);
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

/** Firma el banner de una campaña de Marketing (`marketing/banners/`): JPEG o PNG. */
export function presignMarketingBanner(input: {
  contentType: MarketingBannerType;
  sizeBytes: number;
}): Promise<UploadTicket> {
  return requestForCurrentSession<UploadTicket>('/admin/marketing/uploads/banner', {
    method: 'POST',
    data: input,
  });
}

/** Firma, sube y devuelve la URL pública del banner de la campaña. */
export async function uploadMarketingBanner(file: File): Promise<string> {
  const startedBy = currentSessionScope();
  const validation = validateMarketingBannerFile(file);
  if (!validation.ok) throw new Error(validation.error);

  const ticket = await presignMarketingBanner({
    contentType: validation.contentType as MarketingBannerType,
    sizeBytes: validation.sizeBytes,
  });
  assertSessionScope(startedBy);
  await uploadToSignedUrl(ticket, file);
  assertSessionScope(startedBy);
  return ticket.publicUrl;
}

/** Firma, sube y devuelve la URL pública del logo o banner de la sede. */
export async function uploadEstablishmentImage(
  establishmentId: string,
  file: File,
): Promise<string> {
  const startedBy = currentSessionScope();
  const validation = validateImageFile(file);
  if (!validation.ok) throw new Error(validation.error);

  const ticket = await presignEstablishmentImage(establishmentId, {
    contentType: validation.contentType,
    sizeBytes: validation.sizeBytes,
  });
  assertSessionScope(startedBy);
  await uploadToSignedUrl(ticket, file);
  assertSessionScope(startedBy);
  return ticket.publicUrl;
}
