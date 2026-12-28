export const makeVenueBranding = () => ({
  primaryColor: '#f00',
  secondaryColor: 'rojo',
  logoUrl: 'https://cdn.example/logo.png',
  bannerUrl: 'javascript:alert(1)',
});

export const mockSafeImageUrl = 'https://cdn.example/a.jpg';

export const makeFormatOperatingHours = () => ([
  { dayOfWeek: 1, opensAtMinutes: 360, closesAtMinutes: 720 },
  { dayOfWeek: 1, opensAtMinutes: 840, closesAtMinutes: 1320 },
  { dayOfWeek: 0, opensAtMinutes: 480, closesAtMinutes: 600 },
  { dayOfWeek: 9, opensAtMinutes: 0, closesAtMinutes: 60 },
]);

export const mockNormalizeSlug = ' Bogot%C3%A1 ';

export const mockNormalizeSlug2 = 'mal%2';

export const makeFilterLabel = () => ([{ slug: 'futbol', name: 'Fútbol' }]);

export const makeVenueSports = () => ([' futbol ', 'tenis', 'futbol', '']);

export const sampleData = {
  assetsAJpgRoute: '/assets/a.jpg',
  evilExampleAJpgRoute: '//evil.example/a.jpg',
  dataImagePngBase64Xx: 'data:image/png;base64,xx',
  safeImageUrlInput: 'javascript:alert(1)',
  venueDistanceLabelValue: 0.35,
  venueDistanceLabelValue2: 3.24,
  venueDistanceLabelValue3: 12,
  sedeNorte: 'sede norte',
  bogota: 'bogota',
  futbol: 'futbol',
  sanJoseDelGolf: 'san-jose_del-golf',
  microFutbol: 'micro-futbol',
  parsePageParamInput: '3',
  parsePageParamWithPoint: '3.9',
  zeroParsePageParam: '0',
  negativeParsePageParam: '-2',
  x: 'x',
  padel: 'padel',
  calistenia: 'calistenia',
} as const;
