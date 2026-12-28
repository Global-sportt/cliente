
export const restrictions = {
  events: {
    permission: 'establishment:read',
    capability: 'eventos.gestionar',
  },
  news: {
    permission: 'establishment:read',
    capability: 'noticias.crear',
    capabilityUnverified: true,
    capabilityUnverifiedReason: 'not-published',
  },
  platformReports: {
    permission: 'report:read',
    scope: 'platform',
  },
} as const;
