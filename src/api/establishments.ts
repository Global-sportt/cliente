import { request, requestForCurrentSession } from './client';
import { accessErrorMessage, apiMessage } from '../lib/errorPresentation';

export { accessErrorMessage, apiMessage };

export type MembershipStatus = 'invited' | 'active' | 'suspended' | 'removed';
export type EstablishmentStatus = 'pending' | 'active' | 'suspended';
/** Estados que acepta el ciclo de vida de plataforma (`PATCH .../status`). */
export type EstablishmentLifecycleStatus = 'active' | 'suspended';
export type SpaceStatus = 'active' | 'inactive' | 'maintenance';

/** Membership of the authenticated user, scoped to one establishment. */
export interface MyEstablishment {
  id: string;
  name: string;
  slug: string;
  status: MembershipStatus;
  groups: string[];
}

export interface EstablishmentDetail {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  status: EstablishmentStatus;
  address?: string | null;
  city?: string | null;
  description?: string | null;
  /** Coordenadas del geocoding; `null` si la dirección aún no se resolvió. */
  latitude?: number | null;
  longitude?: number | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  cancellationPolicy?: string | null;
  usagePolicy?: string | null;
  rules?: string | null;
  /** Solo con `establishment:read`; nunca en el perfil público. */
  transferKey?: string | null;
  paymentReminderMessageTemplate?: string | null;
  notifyOwnerOnBooking?: boolean;
  /** Branding de la ficha pública; `null` deja la marca por defecto. */
  logoUrl?: string | null;
  bannerUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  createdAt: string;
}

export type EstablishmentPatch = {
  /** Datos de contacto que exige el checklist de primer acceso. */
  address?: string | null;
  city?: string | null;
  contactPhone?: string | null;
  paymentReminderMessageTemplate?: string | null;
  /** Identidad visual: solo URLs del almacenamiento firmado o `null`. */
  logoUrl?: string | null;
  bannerUrl?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
};

export interface OperatingHour {
  dayOfWeek: number;
  opensAtMinutes: number;
  closesAtMinutes: number;
}

/** Response of the tenant space endpoints. */
export interface SpaceSummary {
  id: string;
  name: string;
  slug: string;
  sport: string | null;
  /** Court cover; `null` keeps the panel default image. */
  presentationImageUrl: string | null;
  slotMinutes: number;
  bufferMinutes: number;
  /** Fixed hourly rate in minor units, serialized as a decimal string. */
  basePriceMinor: string | null;
  status: SpaceStatus;
  createdAt: string;
  updatedAt: string;
  operatingHours: OperatingHour[];
}

export interface SpaceInput {
  name: string;
  sport: string;
  slotMinutes: number;
  bufferMinutes: number;
  basePriceMinor?: number;
  status: SpaceStatus;
}

export type SpacePatch = Partial<SpaceInput> & {
  /** Update-only field: the API rejects it on create. */
  presentationImageUrl?: string | null;
};

export interface AvailabilitySlot {
  startsAt: string;
  endsAt: string;
  /** Minor units serialized as a decimal string by the API. */
  priceMinor: string;
  currency: string;
  available: boolean;
}

export interface SpaceAvailability {
  date: string;
  timezone: string;
  currency: string;
  spaceId: string;
  slots: AvailabilitySlot[];
}

export const establishmentKeys = {
  mine: ['me', 'establishments'] as const,
  adminList: ['admin', 'establishments'] as const,
  detail: (establishmentId: string) =>
    ['establishment', establishmentId] as const,
  currency: (establishmentId: string) =>
    ['establishment', establishmentId, 'currency'] as const,
  spaces: (establishmentId: string) => ['spaces', establishmentId] as const,
  availability: (establishmentId: string, spaceId: string, date: string) =>
    ['availability', establishmentId, spaceId, date] as const,
  /**
   * Prefijo de la disponibilidad de una cancha en todas sus fechas: las franjas
   * se derivan de la grilla y de la tarifa, así que guardar la cancha invalida
   * cualquier fecha cacheada, no solo la que la página tiene a la vista.
   */
  availabilityForSpace: (establishmentId: string, spaceId: string) =>
    ['availability', establishmentId, spaceId] as const,
};

export function fetchMyEstablishments(): Promise<MyEstablishment[]> {
  return requestForCurrentSession<MyEstablishment[]>('/me/establishments', {
    clearSessionOnStatus: [401],
  });
}

/**
 * Listado de plataforma (`GET /admin/establishments`). Solo responde al
 * administrador maestro; se usa para que pueda elegir cualquier sede en el
 * resumen sin depender de una membresía.
 */
export function fetchAdminEstablishments(): Promise<EstablishmentDetail[]> {
  return requestForCurrentSession<EstablishmentDetail[]>('/admin/establishments');
}

/**
 * Activa o suspende un establecimiento (`PATCH /admin/establishments/:id/status`).
 *
 * Solo plataforma (`establishment:suspend`). La API solo permite
 * `active -> suspended` y `suspended -> active`; `pending` es un estado de
 * aprovisionamiento y responde 409 INVALID_STATE. Suspender no borra canchas,
 * horarios ni reservas.
 *
 * Devuelve la sede actualizada o `null` si la API aplica el cambio con 204 sin
 * cuerpo: el consumidor decide cómo refrescar en ese caso.
 */
export async function updateAdminEstablishmentStatus(
  establishmentId: string,
  status: EstablishmentLifecycleStatus,
): Promise<EstablishmentDetail | null> {
  const updated = await requestForCurrentSession<EstablishmentDetail | null | undefined>(
    `/admin/establishments/${encodeURIComponent(establishmentId)}/status`,
    { method: 'PATCH', data: { status } },
  );
  return updated && typeof updated === 'object' ? updated : null;
}

export interface CreatedEstablishmentDefaultSpace {
  id: string;
  name: string;
  slug: string;
  sport: string;
  presentationImageUrl: string;
}

export interface CreatedEstablishment {
  id: string;
  name: string;
  slug: string;
  defaultSpace: CreatedEstablishmentDefaultSpace;
}

export function createMyEstablishment(input: {
  name: string;
  slug: string;
  address: string;
  city: string;
  contactEmail: string;
  contactPhone: string;
  sport: string;
  transferKey: string;
  timezone?: string;
  currency?: string;
}): Promise<CreatedEstablishment> {
  return requestForCurrentSession<CreatedEstablishment>('/me/establishments', {
    method: 'POST',
    // La API separa las claves por cuenta. El mismo slug conserva la clave
    // incluso si el envío se repite desde otra pestaña o tras recargar.
    headers: { 'Idempotency-Key': `establishment-onboarding-v1:${input.slug}` },
    data: input,
  });
}

export interface PublicEstablishmentProfile {
  name: string;
  slug: string;
  timezone: string;
  currency: string;
  address: string | null;
  city: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  cancellationPolicy: string | null;
  usagePolicy: string | null;
  rules: string | null;
}

/** `GET /public/establishments/:slug` — sin sesión; solo sedes activas. */
export function fetchPublicEstablishment(
  slug: string,
): Promise<PublicEstablishmentProfile> {
  return request<PublicEstablishmentProfile>(
    `/public/establishments/${encodeURIComponent(slug)}`,
  );
}

export function fetchEstablishment(
  establishmentId: string,
): Promise<EstablishmentDetail> {
  return requestForCurrentSession<EstablishmentDetail>(
    `/establishments/${encodeURIComponent(establishmentId)}`,
  );
}

export function updateEstablishment(
  establishmentId: string,
  patch: EstablishmentPatch,
): Promise<EstablishmentDetail> {
  return requestForCurrentSession<EstablishmentDetail>(
    `/establishments/${encodeURIComponent(establishmentId)}`,
    { method: 'PATCH', data: patch },
  );
}

/**
 * `PUT /establishments/:id/transfer-key`.
 *
 * Permiso propio (`establishment:transfer-key`), separado de
 * `establishment:update`: un dueño sin ese permiso no puede rotar la llave.
 * `null` o `''` la limpian; el body vacío responde 400.
 */
export function rotateTransferKey(
  establishmentId: string,
  transferKey: string | null,
): Promise<EstablishmentDetail> {
  // La llave es una escritura autenticada: un 401 tardío no puede reenviarse
  // bajo la cuenta que haya iniciado sesión mientras tanto.
  return requestForCurrentSession<EstablishmentDetail>(
    `/establishments/${encodeURIComponent(establishmentId)}/transfer-key`,
    { method: 'PUT', data: { transferKey } },
  );
}

export function fetchSpaces(establishmentId: string): Promise<SpaceSummary[]> {
  return requestForCurrentSession<SpaceSummary[]>(
    `/establishments/${encodeURIComponent(establishmentId)}/spaces`,
  );
}

export function createSpace(
  establishmentId: string,
  input: SpaceInput,
): Promise<SpaceSummary> {
  return requestForCurrentSession<SpaceSummary>(
    `/establishments/${encodeURIComponent(establishmentId)}/spaces`,
    {
      method: 'POST',
      data: input,
    },
  );
}

export function updateSpace(
  establishmentId: string,
  spaceId: string,
  input: SpacePatch,
): Promise<SpaceSummary> {
  return requestForCurrentSession<SpaceSummary>(
    `/establishments/${encodeURIComponent(establishmentId)}/spaces/${encodeURIComponent(spaceId)}`,
    {
      method: 'PATCH',
      data: input,
    },
  );
}

export function fetchSpaceAvailability(
  establishmentId: string,
  spaceId: string,
  date: string,
): Promise<SpaceAvailability> {
  return requestForCurrentSession<SpaceAvailability>(
    `/establishments/${encodeURIComponent(establishmentId)}/spaces/${encodeURIComponent(spaceId)}/availability`,
    { params: { date } },
  );
}

export function fetchOperatingHours(
  establishmentId: string,
  spaceId: string,
): Promise<OperatingHour[]> {
  return requestForCurrentSession<{ hours: OperatingHour[] }>(
    `/establishments/${encodeURIComponent(establishmentId)}/spaces/${encodeURIComponent(spaceId)}/operating-hours`,
  ).then((response) => response.hours ?? []);
}

/**
 * Replaces the whole weekly grid. The API deletes the previous windows in one
 * transaction, so an empty list is a valid way to leave a court without hours.
 */
export function replaceOperatingHours(
  establishmentId: string,
  spaceId: string,
  hours: OperatingHour[],
): Promise<OperatingHour[]> {
  return requestForCurrentSession<{ hours: OperatingHour[] }>(
    `/establishments/${encodeURIComponent(establishmentId)}/spaces/${encodeURIComponent(spaceId)}/operating-hours`,
    { method: 'PUT', data: { hours } },
  ).then((response) => response.hours ?? []);
}
