export const permissions = {
  'venue:read': 'establishment' as const,
  'booking:cancel': 'own' as const,
  'user:read': 'platform' as const,
};

export const sampleData = {
  missing: 'missing',
  any: 'any',
  venueRead: 'venue:read',
  tenant: 'tenant',
  userRead: 'user:read',
  bookingCancel: 'booking:cancel',
  own: 'own',
} as const;
