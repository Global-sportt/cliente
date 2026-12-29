export const makeVenues = () => ([{ id: 'est-1' }, { id: 'est-2' }]);

export const makePlan = () => ({ id: 'premium', name: 'Premium' });

export const makeCapabilities = () => (['eventos.gestionar']);

export const mockPicked = 'est-2';

export const mockPicked2 = 'est-9';

export const makeCapabilityDeniedError = () => ({ status: 403, code: 'CAPABILITY_DENIED' as const, message: 'x' });

export const makeErrorError = () => ({ status: 500, code: 'ERROR' as const, message: 'x' });
