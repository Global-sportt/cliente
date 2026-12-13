interface VenueMapProps {
  name: string;
  latitude: number | null;
  longitude: number | null;
}

function hasCoordinates(
  latitude: number | null,
  longitude: number | null,
): boolean {
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Mapa embebido de OpenStreetMap a partir de las coordenadas guardadas por el
 * servicio. Sin coordenadas no hay mapa: no se centra en una ciudad genérica.
 */
export function VenueMap({ name, latitude, longitude }: VenueMapProps) {
  if (!hasCoordinates(latitude, longitude)) {
    return (
      <p className="geo-muted">
        Esta sede todavía no tiene coordenadas públicas para mostrar el mapa.
      </p>
    );
  }

  const lat = latitude as number;
  const lng = longitude as number;
  const deltaLat = 0.008;
  const deltaLng = 0.01;
  const bbox = [
    lng - deltaLng,
    lat - deltaLat,
    lng + deltaLng,
    lat + deltaLat,
  ]
    .map((value) => value.toFixed(5))
    .join('%2C');

  return (
    <div className="geo-map">
      <iframe
        title={`Ubicación de ${name} en el mapa`}
        src={`https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lng}`}
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
      />
      <a
        className="geo-map-link"
        href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`}
        target="_blank"
        rel="noreferrer"
      >
        Ver el mapa completo
      </a>
    </div>
  );
}
