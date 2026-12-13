export interface GeoPosition {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

export type GeolocationFailure =
  | 'unsupported'
  | 'denied'
  | 'unavailable'
  | 'timeout';

export class GeolocationError extends Error {
  constructor(readonly code: GeolocationFailure) {
    super(messageFor(code));
    this.name = 'GeolocationError';
  }
}

function messageFor(code: GeolocationFailure): string {
  switch (code) {
    case 'denied':
      return 'No autorizaste compartir tu ubicación. Puedes seguir filtrando por ciudad.';
    case 'unavailable':
      return 'No pudimos obtener tu ubicación. Puedes seguir filtrando por ciudad.';
    case 'timeout':
      return 'La ubicación tardó demasiado. Puedes seguir filtrando por ciudad.';
    default:
      return 'Tu navegador no permite compartir la ubicación. Puedes filtrar por ciudad.';
  }
}

export function geolocationSupported(
  nav: Navigator | undefined = typeof navigator === 'undefined'
    ? undefined
    : navigator,
): boolean {
  return Boolean(nav && 'geolocation' in nav && nav.geolocation);
}

/**
 * Pide la ubicación solo cuando la persona lo decide (consentimiento
 * explícito). No se persiste: vive en el estado de la página durante la
 * consulta y el servicio calcula la cercanía.
 */
export function requestGeolocation(
  options: { timeoutMs?: number } = {},
): Promise<GeoPosition> {
  if (!geolocationSupported()) {
    return Promise.reject(new GeolocationError('unsupported'));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: Number.isFinite(position.coords.accuracy)
            ? position.coords.accuracy
            : null,
        }),
      (error) => {
        if (error.code === 1) reject(new GeolocationError('denied'));
        else if (error.code === 3) reject(new GeolocationError('timeout'));
        else reject(new GeolocationError('unavailable'));
      },
      {
        enableHighAccuracy: false,
        timeout: options.timeoutMs ?? 8000,
        maximumAge: 60_000,
      },
    );
  });
}
