/** Slugs alineados con `ESTABLISHMENT_SPORT_SLUGS` de la API. */
export const ESTABLISHMENT_SPORT_VALUES = [
  'futbol',
  'futsal',
  'microfutbol',
  'padel',
  'baloncesto',
  'voleibol',
  'tenis',
  'natacion',
] as const;

export type EstablishmentSportValue = (typeof ESTABLISHMENT_SPORT_VALUES)[number];

export const ESTABLISHMENT_SPORT_LABELS: Record<EstablishmentSportValue, string> = {
  futbol: 'Fútbol',
  futsal: 'Futsal',
  microfutbol: 'Microfútbol',
  padel: 'Pádel',
  baloncesto: 'Baloncesto',
  voleibol: 'Voleibol',
  tenis: 'Tenis',
  natacion: 'Natación',
};