/**
 * Validación y lectura de la foto de la ficha del cliente.
 *
 * La imagen se envía como data URL para que la API la persista sin depender de
 * un endpoint multipart; el límite evita guardar archivos enormes en la ficha.
 */

export const MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
export const PROFILE_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface ImageCandidate {
  type: string;
  size: number;
}

export function imageFileError(file: ImageCandidate | null | undefined): string | null {
  if (!file) return 'Selecciona una imagen.';
  if (!PROFILE_PHOTO_TYPES.includes(file.type as (typeof PROFILE_PHOTO_TYPES)[number])) {
    return 'Usa una imagen JPG, PNG o WebP.';
  }
  if (file.size > MAX_PROFILE_PHOTO_BYTES) {
    return 'La imagen no puede pesar más de 2 MB.';
  }
  return null;
}

export function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No pudimos leer la imagen.'));
    };
    reader.onerror = () => reject(new Error('No pudimos leer la imagen.'));
    reader.readAsDataURL(file);
  });
}
