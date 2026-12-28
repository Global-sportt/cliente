export const makeAuthenticatedUseAuthResponse = () => ({ status: 'authenticated' as const });

export const makeAnonymousUseAuthResponse = () => ({ status: 'anonymous' as const });
