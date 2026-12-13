import { ApiError, request, requestForCurrentSession } from './client';
import type { CreatedEstablishment } from './establishments';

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
): Promise<CreatedEstablishment> {
  return requestForCurrentSession<CreatedEstablishment>('/portal/establishments', {
    method: 'POST',
    headers: {
      'Idempotency-Key': `${PORTAL_ESTABLISHMENT_IDEMPOTENCY_PREFIX}:${input.slug}`,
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
