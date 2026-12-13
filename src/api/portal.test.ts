/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from './client';
import {
  createPortalEstablishment,
  isAccountAlreadyExists,
  isIdempotencyKeyReused,
  isSlugTaken,
  onboardOwner,
  PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX,
  type OwnerOnboardingInput,
} from './portal';
import { installTransport } from './testTransport';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

const input: OwnerOnboardingInput = {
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

describe('onboardOwner', () => {
  it('crea dueño y sede en una sola petición', async () => {
    const result = {
      user: {
        id: 'u1',
        email: 'camila@example.com',
        status: 'active',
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
          sport: 'futbol',
          presentationImageUrl: 'cancha.jpg',
        },
      },
      verification: { required: true },
    };
    transport = installTransport(() => ({ status: 201, data: result }));

    await expect(onboardOwner(input)).resolves.toEqual(result);

    expect(transport.requests).toHaveLength(1);
    const [request] = transport.requests;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/portal/owner-onboarding');
    expect(JSON.parse(String(request.data))).toEqual(input);
  });
});

describe('createPortalEstablishment', () => {
  it('usa la sesión y la clave de idempotencia del slug', async () => {
    transport = installTransport(() => ({
      status: 201,
      data: { id: 'est-2', name: 'Sede Nueva', slug: 'sede-nueva' },
    }));

    const created = await createPortalEstablishment({
      name: 'Sede Nueva',
      slug: 'sede-nueva',
      timezone: 'America/Bogota',
      currency: 'COP',
      transferKey: 'llave-segura-2026',
    });

    expect(created.id).toBe('est-2');
    const [request] = transport.requests;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/portal/establishments');
    expect(request.headers.get('Idempotency-Key')).toBe(
      `${PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX}:sede-nueva`,
    );
    expect(JSON.parse(String(request.data))).toMatchObject({
      name: 'Sede Nueva',
      slug: 'sede-nueva',
    });
    expect(JSON.parse(String(request.data))).not.toHaveProperty('ownerUserId');
  });
});

describe('códigos de conflicto', () => {
  const conflict = (code: string) =>
    new ApiError(409, { status: 409, code, message: 'conflicto' });

  it('reconoce una cuenta duplicada', () => {
    expect(isAccountAlreadyExists(conflict('ACCOUNT_ALREADY_EXISTS'))).toBe(true);
    expect(isAccountAlreadyExists(conflict('ESTABLISHMENT_SLUG_TAKEN'))).toBe(false);
    expect(isAccountAlreadyExists(new Error('boom'))).toBe(false);
    expect(
      isAccountAlreadyExists(
        new ApiError(400, { status: 400, code: 'ACCOUNT_ALREADY_EXISTS', message: 'x' }),
      ),
    ).toBe(false);
  });

  it('reconoce el slug ocupado', () => {
    expect(isSlugTaken(conflict('ESTABLISHMENT_SLUG_TAKEN'))).toBe(true);
    expect(isSlugTaken(conflict('ACCOUNT_ALREADY_EXISTS'))).toBe(false);
    expect(isSlugTaken(undefined)).toBe(false);
  });

  it('reconoce la clave de idempotencia reutilizada con otros datos', () => {
    expect(isIdempotencyKeyReused(conflict('IDEMPOTENCY_KEY_REUSED'))).toBe(true);
    expect(isIdempotencyKeyReused(conflict('ESTABLISHMENT_SLUG_TAKEN'))).toBe(false);
    expect(isIdempotencyKeyReused(new Error('boom'))).toBe(false);
    expect(
      isIdempotencyKeyReused(
        new ApiError(400, { status: 400, code: 'IDEMPOTENCY_KEY_REUSED', message: 'x' }),
      ),
    ).toBe(false);
  });
});
