/**
 * Huella corta y estable de un cuerpo JSON.
 *
 * Se usa para derivar la clave de idempotencia de un alta: el mismo cuerpo
 * produce siempre la misma huella (reintento seguro) y un cuerpo distinto
 * produce otra (nunca se reutiliza la clave con datos diferentes).
 */

/** Ordena las claves para que el orden de las propiedades no cambie la huella. */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return entries.reduce<Record<string, unknown>>((result, [key, item]) => {
      result[key] = canonicalize(item);
      return result;
    }, {});
  }
  return value;
}

/** FNV-1a de 32 bits en base 36: corta, determinista y sin dependencias. */
export function contentFingerprint(value: unknown): string {
  const text = JSON.stringify(canonicalize(value));
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}
