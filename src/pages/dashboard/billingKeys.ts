export const billingKeys = {
  portfolio: (after: string) => ['billing', after] as const,
  metrics: ['billing-metrics'],
  attempts: (id: string, after: string) => ['billing-attempts', id, after] as const,
  transfers: ['billing-transfers'],
  campaigns: ['campaigns'],
  offers: (venue: string, paused: boolean) => ['recovery-offers', venue, paused] as const,
  transferReport: (periodId?:string) => ['report-transfer', periodId] as const,
  venueOffers: (venue:string) => ['recovery-offers',venue] as const,
  reports: [['billing'], ['billing-metrics'], ['billing-attempts']],
};
