export const makeAnonymousAuth = () => ({ status: 'anonymous' as const });

export const makeCases = () => (['/']);

export const makeLoadingAuth = () => ({ status: 'loading' as const });

export const makeAuthenticatedAuth = () => ({ status: 'authenticated' as const });
