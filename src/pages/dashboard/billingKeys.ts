export const billingKeys = {
  portfolio: (after: string) => ['billing', after] as const,
  metrics: ['billing-metrics'],
  attempts: (id: string, after: string) => ['billing-attempts', id, after] as const,
  transfers: ['billing-transfers'],
  campaigns: ['campaigns'],
  offers: (venue: string, paused: boolean) => ['recovery-offers', venue, paused] as const,
  transferReport: (periodId?:string) => ['report-transfer', periodId] as const,
  venueOffers: (venue:string) => ['recovery-offers',venue] as const,
  /** Registro de incidencia de una sede: la mutación sigue pendiente hasta releer la cartera. */
  incident: (id:string) => ['billing-incident', id] as const,
  /** Prefijo de `incident`, para saber si hay algún registro de incidencia en curso. */
  incidents: ['billing-incident'] as const,
  reports: [['billing'], ['billing-metrics'], ['billing-attempts']],
};
