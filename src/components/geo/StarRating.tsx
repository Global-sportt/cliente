const MAX_STARS = 5;

interface StarRatingProps {
  /** Promedio o calificación en estrellas (1–5). `null` no pinta nada. */
  average: number | null | undefined;
  /**
   * Número de reseñas que forman el promedio. Se omite al pintar la
   * calificación de una sola reseña; con `0` no se pinta la valoración.
   */
  count?: number | null;
  /** Muestra el número junto a las estrellas (por defecto sí). */
  showValue?: boolean;
  className?: string;
}

/**
 * Estrellas de una valoración.
 *
 * El relleno es proporcional al promedio (4.3 pinta 86 % de la fila), así que
 * una media con decimales se ve tal cual y no redondeada a media estrella. El
 * componente es accesible como imagen con su etiqueta en texto («4.3 de 5
 * estrellas, 12 reseñas»); sin promedio o sin reseñas no muestra nada.
 */
export function StarRating({
  average,
  count,
  showValue = true,
  className,
}: StarRatingProps) {
  const value =
    typeof average === 'number' && Number.isFinite(average)
      ? Math.min(MAX_STARS, Math.max(0, average))
      : null;
  const total =
    typeof count === 'number' && Number.isFinite(count) && count > 0
      ? Math.floor(count)
      : null;

  if (value === null) return null;
  if (count !== undefined && count !== null && total === null) return null;

  const label =
    total === null
      ? `${value.toFixed(1)} de 5 estrellas`
      : `${value.toFixed(1)} de 5 estrellas, ${total} ${total === 1 ? 'reseña' : 'reseñas'}`;

  return (
    <span
      className={['geo-rating', className].filter(Boolean).join(' ')}
      role="img"
      aria-label={label}
      title={label}
    >
      <span className="geo-rating-stars" aria-hidden="true">
        <span className="geo-rating-base">★★★★★</span>
        <span
          className="geo-rating-fill"
          style={{ width: `${(value / MAX_STARS) * 100}%` }}
        >
          ★★★★★
        </span>
      </span>
      <span className="geo-rating-text" aria-hidden="true">
        {showValue && (
          <span className="geo-rating-value">{value.toFixed(1)}</span>
        )}
        {total !== null && <span className="geo-rating-count">({total})</span>}
      </span>
    </span>
  );
}
