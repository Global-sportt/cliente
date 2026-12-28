import { type OwnerOnboardingInput } from '../../../src/api/portal';

export const input: OwnerOnboardingInput = {
  user: {
    email: 'camila@example.com',
    nationalId: '1012345678',
    displayName: 'Camila Ríos',
    password: 'frase-segura-2026',
  },
  establishment: {
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    timezone: 'America/Bogota',
    currency: 'COP',
    transferKey: 'llave-segura-2026',
  },
};

export const makeActiveResult = () => ({
  user: {
    id: 'u1',
    email: 'camila@example.com',
    status: 'active' as const,
    displayName: 'Camila Ríos',
    nationalId: '1012345678',
    emailVerified: false,
  },
  establishment: {
    id: 'est-1',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    defaultSpace: {
      id: 'sp-1',
      name: 'Cancha 1',
      slug: 'cancha-1',
      sport: 'futbol' as const,
      presentationImageUrl: 'cancha.jpg',
    },
  },
  verification: { required: true },
});

export const makeHttp201Id = () => ({
  status: 201,
  data: { id: 'est-2', name: 'Sede Nueva', slug: 'sede-nueva' },
});

export const makeInput = () => ({
  name: 'Sede Nueva',
  slug: 'sede-nueva',
  timezone: 'America/Bogota',
  currency: 'COP' as const,
  transferKey: 'llave-segura-2026',
});

export const makeEstablishmentIdempotencyKey = () => ({ ...makeInput(), name: 'Sede Nueva 2' });

export const makeAccountAlreadyExistsError = () => ({ status: 400, code: 'ACCOUNT_ALREADY_EXISTS' as const, message: 'x' });

export const makeIdempotencyKeyReusedError = () => ({ status: 400, code: 'IDEMPOTENCY_KEY_REUSED' as const, message: 'x' });

export const sampleData = {
  message: 'conflicto',
  accountAlreadyExists: 'ACCOUNT_ALREADY_EXISTS',
  establishmentSlugTaken: 'ESTABLISHMENT_SLUG_TAKEN',
  idempotencyKeyReused: 'IDEMPOTENCY_KEY_REUSED',
} as const;
