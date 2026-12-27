import { useEffect, useState, type FormEvent } from 'react';
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  fetchMyVenueReview,
  fetchVenueReviews,
  saveVenueReview,
  VENUE_REVIEWS_PAGE_SIZE,
  VENUE_REVIEW_MAX_COMMENT,
  type SaveVenueReviewInput,
} from '../../api/reviews';
import { useOptionalAuth } from '../../auth/AuthProvider';
import { normalizeSlug } from '../../lib/geo';
import { Alert } from '../Alert';
import { StarRating } from './StarRating';

const STARS = [1, 2, 3, 4, 5] as const;

/** Fecha legible de la reseña; un valor inválido no rompe la lista. */
function formatReviewDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

interface VenueReviewsProps {
  slug: string;
  establishmentId: string;
  /** Promedio que ya trae la ficha; la lista lo refresca al cargar. */
  ratingAverage: number | null;
  ratingCount: number;
}

/**
 * Sección de reseñas de la ficha pública.
 *
 * Lee la lista paginada por cursor y el promedio que publica la API (nunca
 * calcula estrellas por su cuenta). Con sesión consulta la reseña propia: si
 * la persona ya completó una reserva en la sede puede calificar y escribir un
 * comentario; guardar otra vez actualiza la misma reseña y refresca el
 * promedio de la ficha.
 */
export function VenueReviews({
  slug,
  establishmentId,
  ratingAverage,
  ratingCount,
}: VenueReviewsProps) {
  const auth = useOptionalAuth();
  const authenticated = auth?.status === 'authenticated';
  const queryClient = useQueryClient();

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saved, setSaved] = useState(false);

  const reviewsQuery = useInfiniteQuery({
    queryKey: ['venue-reviews', slug],
    queryFn: ({ pageParam }) =>
      fetchVenueReviews(slug, {
        cursor: pageParam,
        limit: VENUE_REVIEWS_PAGE_SIZE,
      }),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) =>
      lastPage.hasMore && lastPage.nextCursor ? lastPage.nextCursor : undefined,
    retry: 1,
  });

  const myReviewQuery = useQuery({
    queryKey: ['my-venue-review', establishmentId],
    queryFn: () => fetchMyVenueReview(establishmentId),
    enabled: authenticated && Boolean(establishmentId),
    retry: false,
  });

  const myReview = myReviewQuery.data?.review ?? null;

  useEffect(() => {
    if (!myReview) return;
    setRating(myReview.rating);
    setComment(myReview.comment ?? '');
  }, [myReview]);

  const saveMutation = useMutation({
    mutationFn: (input: SaveVenueReviewInput) =>
      saveVenueReview(establishmentId, input),
    onSuccess: (result) => {
      setSaved(true);
      queryClient.setQueryData(['my-venue-review', establishmentId], result);
      void queryClient.invalidateQueries({ queryKey: ['venue-reviews', slug] });
      void queryClient.invalidateQueries({
        queryKey: ['public-venue', normalizeSlug(slug)],
      });
    },
  });

  const reviews = reviewsQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const average =
    reviewsQuery.data?.pages[0]?.ratingAverage ?? ratingAverage ?? null;
  const count = reviewsQuery.data?.pages[0]?.ratingCount ?? ratingCount ?? 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (rating < 1) return;
    saveMutation.mutate({ rating, comment });
  };

  const pickRating = (value: number) => {
    setRating(value);
    setSaved(false);
  };

  return (
    <section aria-labelledby="geo-detail-reviews">
      <h2 id="geo-detail-reviews">Reseñas</h2>

      {average !== null && count > 0 ? (
        <p className="geo-reviews-summary">
          <StarRating average={average} count={count} />
        </p>
      ) : (
        <p className="geo-muted">Esta sede todavía no tiene reseñas.</p>
      )}

      {!authenticated && (
        <p className="geo-reviews-login">
          ¿Ya jugaste aquí? <Link to="/login">Inicia sesión</Link> para
          calificar la sede.
        </p>
      )}

      {authenticated && myReviewQuery.isPending && (
        <p className="geo-muted" role="status">
          Cargando tu reseña…
        </p>
      )}

      {authenticated && myReviewQuery.isError && (
        <Alert error={myReviewQuery.error} />
      )}

      {authenticated &&
        myReviewQuery.data &&
        (myReviewQuery.data.canReview ? (
          <form className="geo-review-form" onSubmit={submit}>
            <fieldset className="geo-review-fieldset">
              <legend>
                {myReview ? 'Tu calificación' : 'Califica esta sede'}
              </legend>
              <div className="geo-review-picker">
                {STARS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`geo-review-star${value <= rating ? ' geo-review-star--on' : ''}`}
                    aria-label={`Calificar con ${value} ${value === 1 ? 'estrella' : 'estrellas'}`}
                    aria-pressed={rating === value}
                    onClick={() => pickRating(value)}
                  >
                    ★
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="geo-review-comment">
              <span>Comentario (opcional)</span>
              <textarea
                value={comment}
                rows={3}
                maxLength={VENUE_REVIEW_MAX_COMMENT}
                placeholder="Cuenta cómo te fue en esta sede"
                onChange={(event) => {
                  setComment(event.target.value);
                  setSaved(false);
                }}
              />
            </label>

            {saveMutation.isError && <Alert error={saveMutation.error} />}
            {saved && (
              <p className="geo-review-saved" role="status">
                ¡Gracias! Tu reseña quedó publicada.
              </p>
            )}

            <button
              type="submit"
              className="button button-primary"
              disabled={rating < 1 || saveMutation.isPending}
            >
              {saveMutation.isPending
                ? 'Guardando…'
                : myReview
                  ? 'Actualizar reseña'
                  : 'Publicar reseña'}
            </button>
          </form>
        ) : (
          <p className="geo-muted">
            Podrás calificar esta sede cuando completes una reserva en ella.
          </p>
        ))}

      {reviewsQuery.isPending && (
        <p className="geo-loading" role="status">
          Cargando reseñas…
        </p>
      )}

      {reviewsQuery.isError && (
        <div className="geo-error">
          <Alert error={reviewsQuery.error} />
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void reviewsQuery.refetch()}
          >
            Reintentar
          </button>
        </div>
      )}

      {reviews.length > 0 && (
        <ul className="geo-review-list">
          {reviews.map((review) => (
            <li key={review.id}>
              <article className="geo-review">
                <header className="geo-review-head">
                  <p className="geo-review-author">{review.authorName}</p>
                  <StarRating average={review.rating} showValue={false} />
                  {formatReviewDate(review.createdAt) && (
                    <time
                      className="geo-review-date"
                      dateTime={review.createdAt}
                    >
                      {formatReviewDate(review.createdAt)}
                    </time>
                  )}
                </header>
                {review.comment && (
                  <p className="geo-review-text">{review.comment}</p>
                )}
              </article>
            </li>
          ))}
        </ul>
      )}

      {reviewsQuery.hasNextPage && (
        <nav className="geo-pagination" aria-label="Paginación de reseñas">
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void reviewsQuery.fetchNextPage()}
            disabled={reviewsQuery.isFetchingNextPage}
          >
            {reviewsQuery.isFetchingNextPage
              ? 'Cargando más…'
              : 'Ver más reseñas'}
          </button>
        </nav>
      )}
    </section>
  );
}
