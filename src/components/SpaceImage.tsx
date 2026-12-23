import { useState } from 'react';

/**
 * Imagen de cancha con respaldo: si la URL guardada falla (404, dominio caído,
 * archivo borrado), muestra la portada propia del deporte antes de dejar el
 * hueco vacío. Un `src` nuevo vuelve a intentar la URL principal.
 */
export function SpaceImage({
  src,
  fallback,
  alt = '',
  className,
  loading,
}: {
  src?: string | null;
  fallback: string;
  alt?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}) {
  const key = src ?? '';
  const [attempt, setAttempt] = useState<{ key: string; stage: number }>({
    key,
    stage: 0,
  });
  const stage = attempt.key === key ? attempt.stage : 0;
  const candidates = [src?.trim(), fallback].filter(
    (value): value is string => Boolean(value),
  );
  const resolved = candidates[stage];

  if (!resolved) return null;

  return (
    <img
      src={resolved}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => setAttempt({ key, stage: stage + 1 })}
    />
  );
}
