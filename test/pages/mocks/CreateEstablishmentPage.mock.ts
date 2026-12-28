import type { AuthSession } from '../../../src/api/types';
import { readEstablishmentDraft } from '../../../src/lib/onboardingDraft';

export const OTHER_USER = {
  id: 'u-9',
  email: 'bruno@example.com',
  displayName: 'Bruno Díaz',
};

export const OWNER_USER = {
  id: 'u-1',
  email: 'ana@example.com',
  displayName: 'Ana Pérez',
};

const CREATED = {
  user: {
    id: 'u-2',
    email: 'camila@example.com',
    status: 'active',
    displayName: 'Camila Ríos',
    nationalId: '1012345678',
    emailVerified: false,
  },
  establishment: {
    id: 'est-new',
    name: 'Cancha Norte',
    slug: 'cancha-norte',
    defaultSpace: {
      id: 'sp-1',
      name: 'Cancha 1',
      slug: 'cancha-1',
      sport: 'futbol',
      presentationImageUrl: 'cancha.jpg',
    },
  },
  verification: { required: true },
};

const SESSION: AuthSession = {
  accessToken: 'token',
  tokenType: 'Bearer',
  expiresIn: 900,
  accessTokenExpiresAt: '2026-12-13T00:00:00Z',
  user: {
    ...OWNER_USER,
    status: 'active',
    emailVerified: true,
    firstName: null,
    lastName: null,
    nationalId: null,
    residenceAddress: null,
    residenceCity: null,
    birthDate: null,
    sex: null,
    avatarUrl: null,
    locale: 'es-CO',
    createdAt: '2026-01-01T00:00:00Z',
  },
};

export const draft = {
  name: 'Cancha Norte',
  slug: 'cancha-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  transferKey: 'llave-segura-2026',
};

export function ownerDraft(userId: string) {
  return readEstablishmentDraft(userId);
}

function createdVenue(id: string) {
  return {
    id,
    name: 'Sede Nueva',
    slug: 'sede-nueva',
    defaultSpace: CREATED.establishment.defaultSpace,
  };
}

export function membershipOf(id: string, name = 'Sede Nueva', slug = 'sede-nueva') {
  return { id, name, slug, status: 'active', groups: ['owner'] };
}

export const ALTERNATIVE_OWNER = { ...draft, name: 'Sede Propia', slug: 'sede-propia' };

export const ALTERNATIVE_TRANSFER = {
  ...draft,
  name: 'Sede Traspaso',
  slug: 'sede-traspaso',
};

export const makeEmailNotVerifiedError = () => ({
  status: 403,
  data: { code: 'EMAIL_NOT_VERIFIED' as const, message: 'Verifica tu correo antes de iniciar sesión.' },
});

export const makeHttp500Response = () => ({ status: 500 });

export const makeCases = () => (['/crear-establecimiento']);

export const makeInput = () => ({
  target: { value: '1012345678' },
});

export const makeCorreoDelPropietarioInput = () => ({
  target: { value: 'camila@example.com' },
});

export const makeNombreDelPropietarioInput = () => ({
  target: { value: 'Camila Ríos' },
});

export const makeInput2 = () => ({
  target: { value: 'frase-segura-2026' },
});

export const makeNombreDelEstablecimientoInput = () => ({
  target: { value: 'Cancha Norte' },
});

export const makeInput3 = () => ({
  target: { value: 'otra-frase-2026' },
});

export const makeHttp201CREATED = () => ({ status: 201, data: CREATED });

export const makeHttp200SESSION = () => ({ status: 200, data: SESSION });

export const makeAccountAlreadyExistsError = () => ({
    status: 409,
    data: {
      code: 'ACCOUNT_ALREADY_EXISTS' as const,
      message: 'Ya existe una cuenta con esos datos.',
    },
  });

export const makeEstablishmentSlugTakenError = () => ({
    status: 409,
    data: {
      code: 'ESTABLISHMENT_SLUG_TAKEN' as const,
      message: 'El slug de la sede ya está en uso.',
    },
  });

export const makeNetworkError = () => ({ error: 'network' as const });

export const makeActiveMemberships = () => ([
  { id: 'e1', name: 'Sede Norte', slug: 'norte', status: 'active' as const, groups: ['owner'] },
  { id: 'e2', name: 'Sede Sur', slug: 'sur', status: 'active' as const, groups: ['player'] },
]);

export const makeEstablishmentDraftInput = () => ({ ...draft, name: 'Sede Borrador', slug: 'sede-borrador' });

export const makeHttp200Response = () => ({
  status: 200,
  data: [membershipOf('est-draft', 'Sede Borrador', 'sede-borrador')],
});

export const makeHttp201Id = () => ({
  status: 201,
  data: {
    id: 'est-draft',
    name: 'Sede Borrador',
    slug: 'sede-borrador',
    defaultSpace: CREATED.establishment.defaultSpace,
  },
});

export const mockReadEstablishmentDraft = 'u-1';

export const makeHttp200Response2 = () => ({ status: 200, data: [membershipOf('est-auth')] });

export const makeHttp201Id2 = () => ({
  status: 201,
  data: {
    id: 'est-auth',
    name: 'Sede Nueva',
    slug: 'sede-nueva',
    defaultSpace: CREATED.establishment.defaultSpace,
  },
});

export const makeFillVenue = () => ({ name: 'Sede Nueva', slug: 'sede-nueva' });

export const makeIdempotencyKeyReusedError = () => ({
    status: 409,
    data: {
      code: 'IDEMPOTENCY_KEY_REUSED' as const,
      message: 'La clave de idempotencia ya se usó con otros datos.',
    },
  });

export const makeFillVenue2 = () => ({ name: 'Sede de Ana', slug: 'sede-de-ana' });

export const mockOwnerDraft = 'u-9';

export const makeHttp201CreatedVenue = () => ({ status: 201, data: createdVenue('est-ana') });

export const makeEstablishmentDraftInput2 = () => ({ ...draft, name: 'Sede Nueva', slug: 'sede-nueva' });

export const makeHttp200Response3 = () => ({ status: 200, data: [membershipOf('est-replay')] });

export const makeTimeoutError = () => ({ error: 'timeout' as const });

export const makeHttp201CreatedVenue2 = () => ({ status: 201, data: createdVenue('est-replay') });

export const makeLlaveDeTransferenciasInput = () => ({
  target: { value: 'llave-distinta-2026' },
});

export const makeHttp200Response4 = () => ({ status: 200, data: [membershipOf('est-ana')] });

export const makeHttp200Response5 = () => ({ status: 200, data: [membershipOf('est-nueva')] });

export const makeHttp201CreatedVenue3 = () => ({ status: 201, data: createdVenue('est-nueva') });

export const makeHttp200Response6 = () => ({ status: 200, data: [membershipOf('est-recovered')] });

export const makeHttp201CreatedVenue4 = () => ({ status: 201, data: createdVenue('est-recovered') });

export const makeNombreDelEstablecimientoInput2 = () => ({
  target: { value: 'Otro nombre' },
});

export const makeHttp200Response7 = () => ({ status: 200, data: [membershipOf('est-fresh')] });

export const makeHttp201CreatedVenue5 = () => ({ status: 201, data: createdVenue('est-fresh') });

export const makeLlaveDeTransferenciasInput2 = () => ({
  target: { value: 'llave-nueva-2026' },
});

export const makeHttp200Response8 = () => ({ status: 200, data: [membershipOf('est-lock')] });

export const makeHttp201CreatedVenue6 = () => ({ status: 201, data: createdVenue('est-lock') });

export const makeMine = () => ([membershipOf('est-otra')]);

export const makeHttp201CreatedVenue7 = () => ({ status: 201, data: createdVenue('est-tarde') });

export const makeMine2 = () => ([membershipOf('est-tarde')]);

export const makeHttp201CreatedVenue8 = () => ({ status: 201, data: createdVenue('est-red') });

export const makeHttp200Response9 = () => ({ status: 200, data: [membershipOf('est-red')] });

export const makeEstablishmentConfirmationInput = () => ({
  userId: 'u-1',
  establishmentId: 'est-pend',
  idempotencyKey: 'key-pend',
  name: 'Sede Pendiente',
  startedAt: 1,
});

export const makeHttp200Response10 = () => ({ status: 200, data: [membershipOf('est-pend', 'Sede Pendiente')] });

export const makeHttp204Response = () => ({ status: 204 });

export const makeNombreDelEstablecimientoInput3 = () => ({
  target: { value: '' },
});

export const makeNombreDelEstablecimientoInput4 = () => ({
  target: { value: 'Sede Editada' },
});

export const makeHttp200Response11 = () => ({ status: 200, data: [membershipOf('est-sin-storage')] });

export const makeHttp201CreatedVenue9 = () => ({ status: 201, data: createdVenue('est-sin-storage') });

export const makeHttp201CreatedVenue10 = () => ({ status: 201, data: createdVenue('est-memoria') });

export const makeHttp200Response12 = () => ({ status: 200, data: [membershipOf('est-memoria')] });

export const makeHttp200Response13 = () => ({ status: 200, data: [membershipOf('est-remount')] });

export const makeHttp201CreatedVenue11 = () => ({ status: 201, data: createdVenue('est-remount') });
