import type { CSSProperties } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { fetchPublicVenue } from '../api/geo';
import { findVenuePaymentBooking } from '../api/myPendingBooking';
import { useOptionalAuth } from '../auth/AuthProvider';
import { Alert } from '../components/Alert';
import { AppDownload } from '../components/geo/AppDownload';
import { GeoLayout } from '../components/geo/GeoLayout';
import { StarRating } from '../components/geo/StarRating';
import { VenueMap } from '../components/geo/VenueMap';
import { VenueReviews } from '../components/geo/VenueReviews';
import logo from '../assets/logo.png';
import {
  formatOperatingHours,
  normalizeSlug,
  safeImageUrl,
  venueBranding,
  venueDistanceLabel,
  venuePath,
  venueSportLabel,
  venueSports,
} from '../lib/geo';
import { SITE_NAME, usePageMeta } from '../lib/seo';

function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function contactHref(kind: 'tel' | 'mailto', value: string): string | null {
  if (kind === 'tel') {
    const digits = value.replace(/[^\d+]/g, '');
    return digits.length >= 7 ? `tel:${digits}` : null;
  }
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
    ? `mailto:${encodeURIComponent(value)}`
    : null;
}

export function VenueDetailPage() {
  const { slug } = useParams();
  const normalized = normalizeSlug(slug);
  const auth = useOptionalAuth();
  const query = useQuery({
    queryKey: ['public-venue', normalized],
    queryFn: () => fetchPublicVenue(normalized),
    enabled: Boolean(normalized),
    retry: (count, error) => !isNotFound(error) && count < 1,
  });

  const venue = query.data;
  const notFound = !normalized || (query.isError && isNotFound(query.error));
  const brand = venueBranding(venue ?? {});
  const city = venue?.city?.trim();
  const sports = venueSports(venue?.sports);
  const photos = [
    ...new Set(
      (venue?.photos ?? [])
        .map((photo) => safeImageUrl(photo))
        .filter((photo): photo is string => Boolean(photo)),
    ),
  ];
  const description =
    venue?.description?.trim() ||
    (venue
      ? `${venue.name}${city ? ` en ${city}` : ''}: horarios, fotos, ubicación y contacto para reservar tu cancha con Global Sport.`
      : 'Ficha pública de una sede deportiva en Global Sport.');

  // El enlace de pago solo tiene sentido para la persona con sesión: la pagina
  // `/pagar/reserva/:id` resuelve la reserva con `/me/bookings/:id`.
  const paymentQuery = useQuery({
    queryKey: ['venue-pending-payment', venue?.id ?? ''],
    queryFn: () => findVenuePaymentBooking(venue!.id),
    enabled: auth?.status === 'authenticated' && Boolean(venue?.id),
    retry: false,
    staleTime: 30_000,
  });
  const pendingPayment = paymentQuery.data ?? null;

  usePageMeta({
    title: notFound
      ? `No encontramos esta sede | ${SITE_NAME}`
      : venue
        ? `${venue.name}${city ? ` — ${city}` : ''} | ${SITE_NAME}`
        : `Sede deportiva | ${SITE_NAME}`,
    description,
    canonicalPath: venue ? venuePath(venue.slug) : undefined,
    noindex: notFound || !venue,
  });

  if (notFound) {
    return (
      <GeoLayout>
        <section className="geo-empty">
          <p className="eyebrow">404</p>
          <h1>No encontramos esta sede</h1>
          <p>
            La sede no existe o ya no está activa. Consulta el catálogo para ver
            las sedes disponibles.
          </p>
          <Link className="button button-primary" to="/sedes">
            Ver todas las sedes
          </Link>
        </section>
      </GeoLayout>
    );
  }

  if (query.isPending) {
    return (
      <GeoLayout>
        <p className="geo-loading" role="status">
          Cargando la sede…
        </p>
      </GeoLayout>
    );
  }

  if (!venue) {
    return (
      <GeoLayout>
        <div className="geo-error">
          <Alert error={query.error} />
          <button
            type="button"
            className="button button-ghost"
            onClick={() => void query.refetch()}
          >
            Reintentar
          </button>
        </div>
      </GeoLayout>
    );
  }

  const heroStyle: CSSProperties = brand.bannerUrl
    ? {
        backgroundImage: `linear-gradient(120deg, ${brand.primaryColor}dd, ${brand.secondaryColor}88), url("${brand.bannerUrl}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : {
        backgroundImage: `linear-gradient(120deg, ${brand.primaryColor}, ${brand.secondaryColor})`,
      };

  const phoneHref = venue.contactPhone
    ? contactHref('tel', venue.contactPhone)
    : null;
  const emailHref = venue.contactEmail
    ? contactHref('mailto', venue.contactEmail)
    : null;
  const spaces = venue.spaces ?? [];
  const distance = venueDistanceLabel(venue.distanceKm);
  const hasPolicies = Boolean(
    venue.cancellationPolicy || venue.usagePolicy || venue.rules,
  );

  return (
    <GeoLayout>
      {query.isRefetchError && (
        <div className="geo-error">
          <p role="status">No pudimos actualizar la ficha. Mostramos la última versión disponible.</p>
          <button
            type="button"
            className="button button-ghost"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Reintentar actualización
          </button>
        </div>
      )}
      <article
        className="geo-detail"
        style={
          {
            '--geo-brand': brand.primaryColor,
            '--geo-brand-accent': brand.secondaryColor,
          } as CSSProperties
        }
      >
        <header className="geo-detail-hero" style={heroStyle}>
          <div className="geo-detail-brand">
            <img
              src={brand.logoUrl ?? logo}
              alt={brand.logoUrl ? venue.name : 'Global Sport'}
            />
          </div>
          <div className="geo-detail-heading">
            <p className="eyebrow">Sede Global Sport</p>
            <h1>{venue.name}</h1>
            <p className="geo-detail-place">
              {[city, venue.address].filter(Boolean).join(' · ') ||
                'Ubicación por confirmar'}
            </p>
            {(venue.ratingCount ?? 0) > 0 && (
              <p className="geo-detail-rating">
                <StarRating
                  average={venue.ratingAverage ?? null}
                  count={venue.ratingCount}
                />
              </p>
            )}
            {distance && (
              <p className="geo-detail-distance">A {distance} de ti</p>
            )}
            {sports.length > 0 && (
              <ul className="geo-chips" aria-label="Deportes">
                {sports.map((sport) => (
                  <li key={sport} className="geo-chip">
                    {venueSportLabel(sport)}
                  </li>
                ))}
              </ul>
            )}
            <a className="button button-primary geo-detail-cta" href="#descargar-app">
              Reservar en la app
            </a>
          </div>
        </header>

        <div className="geo-detail-grid">
          <div className="geo-detail-main">
            <section aria-labelledby="geo-detail-hours">
              <h2 id="geo-detail-hours">Horarios</h2>
              {spaces.length === 0 ? (
                <p className="geo-muted">Horarios por confirmar.</p>
              ) : (
                spaces.map((space) => {
                  const days = formatOperatingHours(space.operatingHours);
                  const sport = venueSportLabel(space.sport);
                  return (
                    <div key={space.id} className="geo-space-hours">
                      <h3>
                        {space.name}
                        {sport ? ` · ${sport}` : ''}
                      </h3>
                      {days.length === 0 ? (
                        <p className="geo-muted">Horarios por confirmar.</p>
                      ) : (
                        <dl>
                          {days.map((day) => (
                            <div key={day.dayOfWeek} className="geo-hours-row">
                              <dt>{day.dayName}</dt>
                              <dd>{day.ranges.join(', ')}</dd>
                            </div>
                          ))}
                        </dl>
                      )}
                    </div>
                  );
                })
              )}
            </section>

            {photos.length > 0 && (
              <section aria-labelledby="geo-detail-photos">
                <h2 id="geo-detail-photos">Fotos</h2>
                <ul className="geo-gallery">
                  {photos.slice(0, 8).map((photo, index) => (
                    <li key={photo}>
                      <img
                        src={photo}
                        alt={`${venue.name} — foto ${index + 1}`}
                        loading="lazy"
                      />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <VenueReviews
              key={venue.id}
              slug={venue.slug}
              establishmentId={venue.id}
              ratingAverage={venue.ratingAverage ?? null}
              ratingCount={venue.ratingCount ?? 0}
            />

            <section aria-labelledby="geo-detail-location">
              <h2 id="geo-detail-location">Ubicación</h2>
              {venue.address ? (
                <p>{venue.address}</p>
              ) : (
                <p className="geo-muted">Dirección por confirmar.</p>
              )}
              <VenueMap
                name={venue.name}
                latitude={venue.latitude}
                longitude={venue.longitude}
              />
            </section>

            {hasPolicies && (
              <section aria-labelledby="geo-detail-policies">
                <h2 id="geo-detail-policies">Antes de reservar</h2>
                {venue.cancellationPolicy && (
                  <div className="geo-policy">
                    <h3>Política de cancelación</h3>
                    <p>{venue.cancellationPolicy}</p>
                  </div>
                )}
                {venue.usagePolicy && (
                  <div className="geo-policy">
                    <h3>Política de uso</h3>
                    <p>{venue.usagePolicy}</p>
                  </div>
                )}
                {venue.rules && (
                  <div className="geo-policy">
                    <h3>Reglas de la sede</h3>
                    <p>{venue.rules}</p>
                  </div>
                )}
              </section>
            )}

            <AppDownload />
          </div>

          <aside className="geo-detail-aside" aria-labelledby="geo-detail-contact">
            <h2 id="geo-detail-contact">Contacto</h2>
            <ul className="geo-contact-list">
              {phoneHref && venue.contactPhone && (
                <li>
                  <span>Teléfono</span>
                  <a href={phoneHref}>{venue.contactPhone}</a>
                </li>
              )}
              {emailHref && venue.contactEmail && (
                <li>
                  <span>Correo</span>
                  <a href={emailHref}>{venue.contactEmail}</a>
                </li>
              )}
              {!phoneHref && !emailHref && (
                <li className="geo-muted">Contacto por confirmar.</li>
              )}
            </ul>

            {pendingPayment && (
              <div className="geo-pending-payment">
                <p>Tienes una reserva pendiente de pago en esta sede.</p>
                <Link
                  className="button button-primary"
                  to={`/pagar/reserva/${encodeURIComponent(pendingPayment.id)}`}
                >
                  Pagar mi reserva
                </Link>
              </div>
            )}

            <p className="geo-detail-note">
              Las reservas se gestionan desde la app de Global Sport.
            </p>
          </aside>
        </div>
      </article>
    </GeoLayout>
  );
}
