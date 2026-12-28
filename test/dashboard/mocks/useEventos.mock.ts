export const makeMockResetResponse = () => ([
  { id: 's1', code: 'futbol' as const, name: 'Fútbol' },
]);

export const makeMockResetResponse2 = () => ({ id: 'c1', name: 'Copa' });

export const mockUseEventSports = 'est-1';

export const makePublishedUseCompetitions = () => ({ status: 'published' as const, sportCode: 'padel' });

export const makeUseAuthorizedEventVenues = () => (['est-1', 'est-2']);

export const sampleData = {
  c1Id: 'c1',
  tenis: 'tenis',
} as const;
