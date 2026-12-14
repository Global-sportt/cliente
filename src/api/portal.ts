import { ApiError, request, requestForCurrentSession } from './client';
import type { CreatedEstablishment } from './establishments';
import { contentFingerprint } from '../lib/fingerprint';

/**
 * Alta de sede desde el portal. El wizard nunca crea la cuenta por separado:
 * o manda dueño + sede juntos (`/portal/owner-onboarding`) o reutiliza la
 * sesión actual (`/portal/establishments`).
 */

export interface PortalEstablishmentInput {
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  transferKey: string;
}

export interface OwnerOnboardingUserInput {
  email: string;
  nationalId: string;
  displayName: string;
  password: string;
}

export interface OwnerOnboardingInput {
  user: OwnerOnboardingUserInput;
  establishment: PortalEstablishmentInput;
}

export interface OwnerOnboardingUser {
  id: string;
  email: string;
  status: string;
  displayName: string;
  nationalId: string;
  emailVerified: boolean;
}

export interface OwnerOnboardingResult {
  user: OwnerOnboardingUser;
  establishment: CreatedEstablishment;
  defaultSpace?: CreatedEstablishment['defaultSpace'];
  owner?: {
    membershipId: string;
    userId: string;
    status: string;
    groups: string[];
  };
  verification?: { required: boolean };
  dev?: { verificationToken: string };
}

export const PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX = 'establishment-onboarding-v1';

/**
 * La clave cubre el cuerpo exacto: repetir los mismos datos devuelve el alta
 * original, pero corregir cualquier campo (aunque el slug se mantenga) usa otra
 * clave en vez de provocar un 409 por reutilizar la clave con otros datos.
 */
export function establishmentIdempotencyKey(
  input: PortalEstablishmentInput,
): string {
  return [
    PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX,
    input.slug,
    contentFingerprint({
      name: input.name,
      slug: input.slug,
      timezone: input.timezone,
      currency: input.currency,
      transferKey: input.transferKey,
    }),
  ].join(':');
}

/** Dueño nuevo + primera sede en una sola petición. */
export function onboardOwner(input: OwnerOnboardingInput): Promise<OwnerOnboardingResult> {
  return request<OwnerOnboardingResult>('/portal/owner-onboarding', {
    method: 'POST',
    data: input,
  });
}

/**
 * Sede para una cuenta existente (jugador, equipo o dueño multisede). La
 * misma clave de idempotencia permite reintentar sin duplicar la sede.
 */
export function createPortalEstablishment(
  input: PortalEstablishmentInput,
  idempotencyKey: string = establishmentIdempotencyKey(input),
): Promise<CreatedEstablishment> {
  return requestForCurrentSession<CreatedEstablishment>('/portal/establishments', {
    method: 'POST',
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
    data: input,
  });
}

/** La API responde 409 cuando el correo o la cédula ya tienen cuenta. */
export function isAccountAlreadyExists(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.code === 'ACCOUNT_ALREADY_EXISTS'
  );
}

export function isSlugTaken(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.code === 'ESTABLISHMENT_SLUG_TAKEN'
  );
}

/**
 * La API guarda la clave junto al hash del cuerpo: repetir los mismos datos
 * devuelve el alta original, pero cambiar cualquier campo con la misma clave
 * responde 409. Para el usuario significa lo mismo que un slug ocupado: ya
 * existe una sede con ese identificador y hay que cambiarlo.
 */
export function isIdempotencyKeyReused(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.status === 409 &&
    error.code === 'IDEMPOTENCY_KEY_REUSED'
  );
}

/**
 * La petición salió con una sesión que ya no es la actual (otra cuenta entró,
 * o el usuario salió). La respuesta no debe adoptarse ni mostrarse: pertenece
 * a la sesión anterior.
 */
export function isSessionChanged(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'SESSION_CHANGED';
}
