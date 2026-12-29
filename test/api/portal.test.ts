/** @vitest-environment jsdom */
import {
  sampleData,
  input,
  makeActiveResult,
  makeHttp201Id,
  makeInput,
  makeEstablishmentIdempotencyKey,
  makeAccountAlreadyExistsError,
  makeIdempotencyKeyReusedError,
} from './mocks/portal.mock';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../src/api/client';
import { createPortalEstablishment, establishmentIdempotencyKey, isAccountAlreadyExists, isIdempotencyKeyReused, isSlugTaken, onboardOwner, PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX } from '../../src/api/portal';
import { installTransport } from './mocks/testTransport.mock';

let transport: ReturnType<typeof installTransport> | undefined;

afterEach(() => {
  transport?.restore();
  transport = undefined;
});

describe('onboardOwner', () => {
  it('crea dueño y sede en una sola petición', async () => {
    const result = makeActiveResult();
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
  it('usa la sesión y una clave de idempotencia con la huella del cuerpo', async () => {
    transport = installTransport(() => (makeHttp201Id()));

    const input = makeInput();
    const created = await createPortalEstablishment(input);

    expect(created.id).toBe('est-2');
    const [request] = transport.requests;
    expect(request.method).toBe('post');
    expect(request.url).toBe('/portal/establishments');
    // Prefijo + slug + huella: reintentar los mismos datos reusa la clave, pero
    // corregir cualquier campo (aunque el slug se mantenga) estrena una.
    const key = String(request.headers.get('Idempotency-Key') ?? '');
    expect(key).toBe(establishmentIdempotencyKey(input));
    expect(key.startsWith(`${PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX}:sede-nueva:`)).toBe(true);
    expect(key.length).toBeLessThanOrEqual(200);
    expect(
      establishmentIdempotencyKey(makeEstablishmentIdempotencyKey()),
    ).not.toBe(key);
    expect(JSON.parse(String(request.data))).toMatchObject({
      name: 'Sede Nueva',
      slug: 'sede-nueva',
    });
    expect(JSON.parse(String(request.data))).not.toHaveProperty('ownerUserId');
  });
});

describe('códigos de conflicto', () => {
  const conflict = (code: string) =>
    new ApiError(409, { status: 409, code, message: sampleData.message });

  it('reconoce una cuenta duplicada', () => {
    expect(isAccountAlreadyExists(conflict(sampleData.accountAlreadyExists))).toBe(true);
    expect(isAccountAlreadyExists(conflict(sampleData.establishmentSlugTaken))).toBe(false);
    expect(isAccountAlreadyExists(new Error('boom'))).toBe(false);
    expect(
      isAccountAlreadyExists(
        new ApiError(400, makeAccountAlreadyExistsError()),
      ),
    ).toBe(false);
  });

  it('reconoce el slug ocupado', () => {
    expect(isSlugTaken(conflict(sampleData.establishmentSlugTaken))).toBe(true);
    expect(isSlugTaken(conflict(sampleData.accountAlreadyExists))).toBe(false);
    expect(isSlugTaken(undefined)).toBe(false);
  });

  it('reconoce la clave de idempotencia reutilizada con otros datos', () => {
    expect(isIdempotencyKeyReused(conflict(sampleData.idempotencyKeyReused))).toBe(true);
    expect(isIdempotencyKeyReused(conflict(sampleData.establishmentSlugTaken))).toBe(false);
    expect(isIdempotencyKeyReused(new Error('boom'))).toBe(false);
    expect(
      isIdempotencyKeyReused(
        new ApiError(400, makeIdempotencyKeyReusedError()),
      ),
    ).toBe(false);
  });
});
