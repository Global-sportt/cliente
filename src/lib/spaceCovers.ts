/**
 * Portadas propias por deporte servidas desde `public/static/space-covers/`.
 * Los archivos los sirve el front en `/static/space-covers/<slug>.jpg`; la API
 * publica las mismas rutas para la cancha por defecto.
 */
export const SPORT_COVER_PATHS = {
  futbol: '/static/space-covers/futbol.jpg',
  futsal: '/static/space-covers/futsal.jpg',
  microfutbol: '/static/space-covers/microfutbol.jpg',
  padel: '/static/space-covers/padel.jpg',
  baloncesto: '/static/space-covers/baloncesto.jpg',
  voleibol: '/static/space-covers/voleibol.jpg',
  tenis: '/static/space-covers/tenis.jpg',
  natacion: '/static/space-covers/natacion.jpg',
} as const;

export type SportCoverSlug = keyof typeof SPORT_COVER_PATHS;

export const DEFAULT_SPORT_COVER = SPORT_COVER_PATHS.futbol;

function normalizeSport(sport: string | null | undefined): string {
  return (sport ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function sportCoverPath(sport: string | null | undefined): string {
  const normalized = normalizeSport(sport);
  if (normalized in SPORT_COVER_PATHS) {
    return SPORT_COVER_PATHS[normalized as SportCoverSlug];
  }
  if (normalized.includes('futbol')) return SPORT_COVER_PATHS.futbol;
  if (normalized.includes('padel')) return SPORT_COVER_PATHS.padel;
  if (normalized.includes('basquet') || normalized.includes('baloncesto')) {
    return SPORT_COVER_PATHS.baloncesto;
  }
  if (normalized.includes('voley') || normalized.includes('voleibol')) {
    return SPORT_COVER_PATHS.voleibol;
  }
  if (normalized.includes('tenis')) return SPORT_COVER_PATHS.tenis;
  if (normalized.includes('natacion')) return SPORT_COVER_PATHS.natacion;
  return DEFAULT_SPORT_COVER;
}
