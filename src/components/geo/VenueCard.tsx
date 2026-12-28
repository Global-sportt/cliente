import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { PublicVenueSummary } from '../../api/geo';
import {
  safeImageUrl,
  venueBranding,
  venueDistanceLabel,
  venuePath,
  venueSportLabel,
  venueSports,
} from '../../lib/geo';
import { StarRating } from './StarRating';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}

export function VenueCard({ venue }: { venue: PublicVenueSummary }) {
  const [imageFailed, setImageFailed] = useState(false);
  const brand = venueBranding(venue);
  const image = imageFailed ? null : safeImageUrl(venue.photoUrl) ?? brand.bannerUrl;
  const logoUrl = safeImageUrl(venue.logoUrl);
  const distance = venueDistanceLabel(venue.distanceKm);
  const sports = venueSports(venue.sports);

  return (
    <li className="geo-venue-card">
      <Link
        to={venuePath(venue.slug)}
        className="geo-venue-link"
        aria-label={`${venue.name}${venue.city ? `, ${venue.city}` : ''}`}
      >
        <div
          className="geo-venue-media"
          style={{ backgroundColor: brand.primaryColor }}
        >
          {image ? (
            <img
              className="geo-venue-photo"
              src={image}
              alt=""
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <span className="geo-venue-initials" aria-hidden="true">
              {initials(venue.name)}
            </span>
          )}
          {logoUrl && (
            <img
              className="geo-venue-logo"
              src={logoUrl}
              alt=""
              loading="lazy"
            />
          )}
          {distance && (
            <span className="geo-venue-distance">A {distance} de ti</span>
          )}
        </div>
        <div className="geo-venue-body">
          <h3>{venue.name}</h3>
          <p className="geo-venue-place">
            {venue.city ?? 'Ciudad por confirmar'}
          </p>
          {(venue.ratingCount ?? 0) > 0 && (
            <StarRating
              average={venue.ratingAverage ?? null}
              count={venue.ratingCount}
              className="geo-venue-rating"
            />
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
          {venue.address && (
            <p className="geo-venue-address">{venue.address}</p>
          )}
        </div>
      </Link>
    </li>
  );
}
