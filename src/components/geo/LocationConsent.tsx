import { useState } from 'react';
import {
  geolocationSupported,
  GeolocationError,
  requestGeolocation,
  type GeoPosition,
} from '../../lib/geolocation';

interface LocationConsentProps {
  position: GeoPosition | null;
  onPosition: (position: GeoPosition) => void;
  onClear: () => void;
}

/**
 * La ubicación es opcional y solo se pide tras un clic explícito. Si el
 * navegador la deniega o falla, el catálogo sigue funcionando por ciudad.
 */
export function LocationConsent({
  position,
  onPosition,
  onClear,
}: LocationConsentProps) {
  const supported = geolocationSupported();
  const [status, setStatus] = useState<'idle' | 'locating'>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const locate = async () => {
    setStatus('locating');
    setMessage(null);
    try {
      onPosition(await requestGeolocation());
    } catch (error) {
      setMessage(
        error instanceof GeolocationError
          ? error.message
          : 'No pudimos obtener tu ubicación. Puedes seguir filtrando por ciudad.',
      );
    } finally {
      setStatus('idle');
    }
  };

  return (
    <section className="geo-location" aria-labelledby="geo-location-title">
      <div>
        <h2 id="geo-location-title" className="geo-location-title">
          {position ? 'Cerca de ti' : '¿Buscas la sede más cercana?'}
        </h2>
        <p id="geo-location-help" className="geo-location-help">
          {position
            ? 'El orden y la distancia provienen del servicio. Puedes quitar tu ubicación cuando quieras.'
            : 'Si autorizas tu ubicación, la usaremos solo para ordenar las sedes por cercanía. No la guardamos y puedes seguir filtrando por ciudad.'}
        </p>
      </div>

      {position ? (
        <button
          type="button"
          className="button button-ghost geo-location-button"
          onClick={() => {
            setMessage(null);
            onClear();
          }}
        >
          Quitar ubicación
        </button>
      ) : supported ? (
        <button
          type="button"
          className="button button-primary geo-location-button"
          onClick={() => void locate()}
          disabled={status === 'locating'}
          aria-describedby="geo-location-help"
        >
          {status === 'locating' ? 'Ubicando…' : 'Usar mi ubicación'}
        </button>
      ) : (
        <p className="geo-location-unsupported">
          Tu navegador no permite compartir la ubicación. Puedes filtrar por
          ciudad.
        </p>
      )}

      <p className="geo-location-status" role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
