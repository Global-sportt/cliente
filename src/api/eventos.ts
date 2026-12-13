import { ApiError, requestForCurrentSession } from './client';
import { safeCheckoutUrl } from '../lib/davipayCheckout';

/**
 * Contratos del bloque de eventos deportivos (ADR-007 de la API).
 *
 * Los importes viajan como string en la unidad mínima cobrable de la moneda
 * (COP en pesos enteros) y el servidor los calcula. Las rutas de administración
 * cuelgan de `/establishments/:establishmentId/eventos`; las del jugador, de
 * `/eventos` y `/me/eventos`, sin sede en la ruta.
 */

export type CompetitionStatus =
  | 'draft'
  | 'published'
  | 'in_progress'
  | 'finished'
  | 'cancelled';

export type CompetitionModality = 'teams' | 'individual';
export type CompetitionVisibility = 'public' | 'private';
export type RegistrationStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'rejected'
  | 'cancelled';
export type MatchStatus = 'scheduled' | 'played' | 'cancelled';
export type TeamVisibility = 'public' | 'private';
export type JoinRequestStatus = 'pending' | 'approved' | 'rejected';

/** Métodos de pago manual que acepta la sede; `card` se rechaza (usa DaviPay). */
export type ManualPaymentMethod = 'cash' | 'transfer';

export interface Sport {
  id: string;
  code: string;
  name: string;
}

export interface CompetitionVenue {
  establishmentId: string;
  name: string;
  slug: string;
  isPrimary: boolean;
}

export interface Competition {
  id: string;
  establishmentId: string;
  sport: Sport;
  name: string;
  modality: CompetitionModality;
  status: CompetitionStatus;
  /** La API de eventos aún no publica visibilidad en todas las ramas. */
  visibility?: CompetitionVisibility;
  venues?: CompetitionVenue[];
  registrationFeeMinor: string;
  currency: string;
  tiebreakCriteria: string[];
  matchDurationMinutes: number | null;
  phases: string[];
  prize: string | null;
  rules: string | null;
  registrationClosesAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  createdAt: string;
  updatedAt: string;
  myRegistrationStatus?: RegistrationStatus | null;
  myTeamId?: string | null;
}

export interface CompetitionSummary extends Competition {
  teamsCount: number;
  registrationsCount: number;
  matchesCount: number;
}

export interface CompetitionInput {
  name: string;
  sportId: string;
  modality: CompetitionModality;
  status?: CompetitionStatus;
  visibility?: CompetitionVisibility;
  venueEstablishmentIds?: string[];
  registrationFeeMinor?: number;
  currency?: string;
  tiebreakCriteria?: string[];
  matchDurationMinutes?: number;
  phases?: string[];
  prize?: string;
  rules?: string;
  registrationClosesAt?: string;
  startsAt?: string;
  endsAt?: string;
}

export type CompetitionPatch = Partial<CompetitionInput>;

export interface MatchResult {
  id: string;
  homeScore: number;
  awayScore: number;
  homeSets: number | null;
  awaySets: number | null;
  homeGames: number | null;
  awayGames: number | null;
  homeYellowCards: number;
  homeRedCards: number;
  awayYellowCards: number;
  awayRedCards: number;
  registeredAt: string;
}

export interface Match {
  id: string;
  competitionId: string;
  groupId: string | null;
  homeRegistrationId: string;
  awayRegistrationId: string;
  status: MatchStatus;
  scheduledAt: string | null;
  result: MatchResult | null;
}

export interface CreateMatchInput {
  homeRegistrationId: string;
  awayRegistrationId: string;
  groupId?: string;
  scheduledAt?: string;
}

export interface RegisterResultInput {
  homeScore: number;
  awayScore: number;
  homeGames?: number;
  awayGames?: number;
  homeYellowCards?: number;
  homeRedCards?: number;
  awayYellowCards?: number;
  awayRedCards?: number;
}

export interface StandingRow {
  position: number;
  registrationId: string;
  teamId: string | null;
  userId: string | null;
  competitorName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  points: number | null;
  goalsFor: number | null;
  goalsAgainst: number | null;
  goalDifference: number | null;
  yellowCards: number | null;
  redCards: number | null;
  setsFor: number | null;
  setsAgainst: number | null;
  setDifference: number | null;
  gamesFor: number | null;
  gamesAgainst: number | null;
  gameDifference: number | null;
}

export interface Standings {
  competitionId: string;
  sportCode: string;
  sportName: string;
  modality: CompetitionModality;
  groupId: string | null;
  phase: string | null;
  generatedAt: string;
  rows: StandingRow[];
}

export interface Registration {
  id: string;
  competitionId: string;
  teamId: string | null;
  userId: string | null;
  status: RegistrationStatus;
  paymentMethod: 'cash' | 'transfer' | 'card' | null;
  amountMinor: string;
  currency: string;
  paidAt: string | null;
  groupId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationWithCompetitor extends Registration {
  teamName: string | null;
  playerName: string | null;
}

export interface MyRegistration extends Registration {
  competitionName: string;
  sportCode: string;
  teamName: string | null;
}

export interface RegistrationPaymentResult {
  registrationId: string;
  status: RegistrationStatus;
  paymentMethod: 'cash' | 'transfer';
  paidAt: string;
  amountMinor: string;
}

/**
 * Respuesta de `POST /eventos/inscripciones/:id/pago-davipay`.
 *
 * Contrato real de `api-cu-competencias`: la API crea la sesión del proveedor y
 * devuelve `sessionId` + `checkoutScriptUrl` + `testMode`. No existe una URL de
 * redirección: el formulario de tarjeta lo renderiza DaviPay en el navegador.
 */
export interface CardPaymentResult {
  paymentId: string;
  reference: string;
  status: string;
  amountMinor: string;
  currency: string;
  checkout: {
    sessionId: string;
    checkoutScriptUrl: string;
    testMode: boolean;
  };
}

export interface Team {
  id: string;
  competitionId: string;
  name: string;
  visibility: TeamVisibility;
  leaderId: string;
  groupId: string | null;
  memberCount: number;
  createdAt: string;
}

export interface TeamRegistration {
  team: Team;
  registration: {
    id: string;
    competitionId: string;
    teamId: string | null;
    status: RegistrationStatus;
    amountMinor: string;
    currency: string;
    paidAt: string | null;
  };
}

export interface JoinTeamResult {
  teamId: string;
  status: 'joined' | 'requested';
  requestId: string | null;
}

export interface JoinRequest {
  id: string;
  teamId: string;
  userId: string;
  status: JoinRequestStatus;
  createdAt: string;
  resolvedAt: string | null;
}

/**
 * Bloque del calendario de partidos: ocupa una cancha con una reserva real, así
 * que la API no admite dos bloques solapados en el mismo espacio.
 */
export interface ScheduleBlock {
  id: string;
  competitionId: string;
  match: {
    id: string;
    status: MatchStatus;
    homeName: string;
    awayName: string;
  };
  establishment: { id: string; name: string; slug: string };
  space: { id: string; name: string };
  startsAt: string;
  endsAt: string;
  bookingId: string;
  durationMinutes: number;
}

/** Detalle que la API adjunta en `details` del 409 `SCHEDULE_CONFLICT`. */
export interface ScheduleConflict {
  spaceId: string;
  startsAt: string;
  endsAt: string;
  occupiedBy: 'booking' | 'match';
  occupyingBookingId: string | null;
  occupyingMatchId: string | null;
  occupyingStartsAt: string | null;
  occupyingEndsAt: string | null;
  occupyingPublicCode: string | null;
}

export interface ScheduleBlockInput {
  establishmentId: string;
  spaceId: string;
  startsAt: string;
  endsAt: string;
}

export interface SchedulePatch {
  spaceId?: string;
  startsAt?: string;
  endsAt?: string;
}

export interface ListCalendarQuery {
  from?: string;
  to?: string;
  spaceId?: string;
}

export const eventosKeys = {
  sports: (establishmentId: string) =>
    ['eventos', establishmentId, 'deportes'] as const,
  competitions: (establishmentId: string) =>
    ['eventos', establishmentId, 'competencias'] as const,
  competition: (establishmentId: string, competitionId: string) =>
    ['eventos', establishmentId, 'competencias', competitionId] as const,
  registrations: (establishmentId: string, competitionId: string) =>
    [
      'eventos',
      establishmentId,
      'competencias',
      competitionId,
      'inscripciones',
    ] as const,
  matches: (establishmentId: string, competitionId: string) =>
    ['eventos', establishmentId, 'competencias', competitionId, 'partidos'] as const,
  standings: (establishmentId: string, competitionId: string) =>
    ['eventos', establishmentId, 'competencias', competitionId, 'tabla'] as const,
  teams: (establishmentId: string, competitionId: string) =>
    ['eventos', establishmentId, 'competencias', competitionId, 'equipos'] as const,
  calendar: (establishmentId: string, competitionId: string) =>
    [
      'eventos',
      establishmentId,
      'competencias',
      competitionId,
      'calendario',
    ] as const,
  playerCompetitions: (establishmentId: string, sportCode?: string) =>
    ['eventos', 'jugador', establishmentId, sportCode ?? null] as const,
};

function tenant(establishmentId: string): string {
  return `/establishments/${encodeURIComponent(establishmentId)}/eventos`;
}

function competitionPath(
  establishmentId: string,
  competitionId: string,
  suffix = '',
): string {
  return `${tenant(establishmentId)}/competencias/${encodeURIComponent(competitionId)}${suffix}`;
}

export function fetchSports(establishmentId: string): Promise<Sport[]> {
  return requestForCurrentSession<Sport[]>(`${tenant(establishmentId)}/deportes`);
}

export function fetchCompetitions(
  establishmentId: string,
  query: { status?: CompetitionStatus; sportCode?: string } = {},
): Promise<Competition[]> {
  return requestForCurrentSession<Competition[]>(`${tenant(establishmentId)}/competencias`, {
    params: query,
  });
}

export function fetchCompetition(
  establishmentId: string,
  competitionId: string,
): Promise<CompetitionSummary> {
  return requestForCurrentSession<CompetitionSummary>(competitionPath(establishmentId, competitionId));
}

export function createCompetition(
  establishmentId: string,
  input: CompetitionInput,
): Promise<Competition> {
  return requestForCurrentSession<Competition>(`${tenant(establishmentId)}/competencias`, {
    method: 'POST',
    data: input,
  });
}

export function updateCompetition(
  establishmentId: string,
  competitionId: string,
  patch: CompetitionPatch,
): Promise<Competition> {
  return requestForCurrentSession<Competition>(competitionPath(establishmentId, competitionId), {
    method: 'PATCH',
    data: patch,
  });
}

export function fetchRegistrations(
  establishmentId: string,
  competitionId: string,
  query: { status?: RegistrationStatus; limit?: number } = {},
): Promise<RegistrationWithCompetitor[]> {
  return requestForCurrentSession<RegistrationWithCompetitor[]>(
    competitionPath(establishmentId, competitionId, '/inscripciones'),
    { params: query },
  );
}

export function updateRegistrationStatus(
  establishmentId: string,
  competitionId: string,
  registrationId: string,
  status: RegistrationStatus,
): Promise<Registration> {
  return requestForCurrentSession<Registration>(
    competitionPath(
      establishmentId,
      competitionId,
      `/inscripciones/${encodeURIComponent(registrationId)}/estado`,
    ),
    { method: 'PATCH', data: { status } },
  );
}

export function payRegistration(
  establishmentId: string,
  competitionId: string,
  registrationId: string,
  method: ManualPaymentMethod,
): Promise<RegistrationPaymentResult> {
  return requestForCurrentSession<RegistrationPaymentResult>(
    competitionPath(
      establishmentId,
      competitionId,
      `/inscripciones/${encodeURIComponent(registrationId)}/pago`,
    ),
    { method: 'POST', data: { method } },
  );
}

export function fetchMatches(
  establishmentId: string,
  competitionId: string,
  query: { groupId?: string; status?: MatchStatus } = {},
): Promise<Match[]> {
  return requestForCurrentSession<Match[]>(competitionPath(establishmentId, competitionId, '/partidos'), {
    params: query,
  });
}

export function createMatch(
  establishmentId: string,
  competitionId: string,
  input: CreateMatchInput,
): Promise<Match> {
  return requestForCurrentSession<Match>(competitionPath(establishmentId, competitionId, '/partidos'), {
    method: 'POST',
    data: input,
  });
}

export function registerMatchResult(
  establishmentId: string,
  competitionId: string,
  matchId: string,
  input: RegisterResultInput,
): Promise<Match> {
  return requestForCurrentSession<Match>(
    competitionPath(
      establishmentId,
      competitionId,
      `/partidos/${encodeURIComponent(matchId)}/resultado`,
    ),
    { method: 'POST', data: input },
  );
}

export function fetchStandings(
  establishmentId: string,
  competitionId: string,
): Promise<Standings> {
  return requestForCurrentSession<Standings>(competitionPath(establishmentId, competitionId, '/tabla'));
}

/**
 * Calendario de bloques de una competencia.
 *
 * Contrato de `EventScheduleService`: la API expone `GET .../calendario` y
 * `POST .../partidos/:matchId/bloque`, y el 409 `SCHEDULE_CONFLICT` trae el
 * detalle de la franja ocupada. Si la rama aún no está desplegada, la pantalla
 * informa el 404 sin inventar bloques locales.
 */
export function fetchCalendar(
  establishmentId: string,
  competitionId: string,
  query: ListCalendarQuery = {},
): Promise<ScheduleBlock[]> {
  return requestForCurrentSession<ScheduleBlock[]>(
    competitionPath(establishmentId, competitionId, '/calendario'),
    { params: query },
  );
}

export function createScheduleBlock(
  establishmentId: string,
  competitionId: string,
  matchId: string,
  input: ScheduleBlockInput,
): Promise<ScheduleBlock> {
  return requestForCurrentSession<ScheduleBlock>(
    competitionPath(
      establishmentId,
      competitionId,
      `/partidos/${encodeURIComponent(matchId)}/bloque`,
    ),
    { method: 'POST', data: input },
  );
}

export function updateScheduleBlock(
  establishmentId: string,
  competitionId: string,
  blockId: string,
  patch: SchedulePatch,
): Promise<ScheduleBlock> {
  return requestForCurrentSession<ScheduleBlock>(
    competitionPath(establishmentId, competitionId, `/calendario/${encodeURIComponent(blockId)}`),
    { method: 'PATCH', data: patch },
  );
}

export function deleteScheduleBlock(
  establishmentId: string,
  competitionId: string,
  blockId: string,
): Promise<void> {
  return requestForCurrentSession<void>(
    competitionPath(establishmentId, competitionId, `/calendario/${encodeURIComponent(blockId)}`),
    { method: 'DELETE' },
  );
}

/** Detalle del 409 de solapamiento, si la API lo adjuntó. */
export function scheduleConflict(error: unknown): ScheduleConflict | null {
  if (!(error instanceof ApiError) || error.code !== 'SCHEDULE_CONFLICT') {
    return null;
  }
  const details = error.problem.details;
  if (!details || typeof details !== 'object') return null;
  const candidate = details as Partial<ScheduleConflict>;
  if (typeof candidate.spaceId !== 'string' || typeof candidate.occupiedBy !== 'string') {
    return null;
  }
  return candidate as ScheduleConflict;
}

// ---------------------------------------------------------------------------
// Rutas del jugador (portal web): sin membresía, con alcance `own`.
// ---------------------------------------------------------------------------

export function fetchPlayerCompetitions(
  establishmentId: string,
  sportCode?: string,
): Promise<Competition[]> {
  return requestForCurrentSession<Competition[]>('/eventos/competencias', {
    params: { establishmentId, ...(sportCode ? { sportCode } : {}) },
  });
}

export function fetchPlayerCompetition(competitionId: string): Promise<Competition> {
  return requestForCurrentSession<Competition>(`/eventos/competencias/${encodeURIComponent(competitionId)}`);
}

export function fetchPlayerTeams(competitionId: string): Promise<Team[]> {
  return requestForCurrentSession<Team[]>(
    `/eventos/competencias/${encodeURIComponent(competitionId)}/equipos`,
  );
}

export function createTeam(
  competitionId: string,
  input: { name: string; visibility?: TeamVisibility },
): Promise<TeamRegistration> {
  return requestForCurrentSession<TeamRegistration>(
    `/eventos/competencias/${encodeURIComponent(competitionId)}/equipos`,
    { method: 'POST', data: input },
  );
}

export function joinTeam(teamId: string): Promise<JoinTeamResult> {
  return requestForCurrentSession<JoinTeamResult>(`/eventos/equipos/${encodeURIComponent(teamId)}/ingreso`, {
    method: 'POST',
  });
}

export function fetchTeamJoinRequests(
  teamId: string,
  status: JoinRequestStatus = 'pending',
): Promise<JoinRequest[]> {
  return requestForCurrentSession<JoinRequest[]>(
    `/eventos/equipos/${encodeURIComponent(teamId)}/solicitudes`,
    { params: { status } },
  );
}

export function resolveTeamJoinRequest(
  teamId: string,
  requestId: string,
  status: Exclude<JoinRequestStatus, 'pending'>,
): Promise<JoinRequest> {
  return requestForCurrentSession<JoinRequest>(
    `/eventos/equipos/${encodeURIComponent(teamId)}/solicitudes/${encodeURIComponent(requestId)}`,
    { method: 'PATCH', data: { status } },
  );
}

export function registerIndividual(competitionId: string): Promise<Registration> {
  return requestForCurrentSession<Registration>(
    `/eventos/competencias/${encodeURIComponent(competitionId)}/inscripciones`,
    { method: 'POST', data: {} },
  );
}

export async function startRegistrationCardPayment(
  registrationId: string,
): Promise<CardPaymentResult> {
  return normalizeCardPaymentResult(
    await requestForCurrentSession<unknown>(
      `/eventos/inscripciones/${encodeURIComponent(registrationId)}/pago-davipay`,
      { method: 'POST' },
    ),
  );
}

function checkoutError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

/**
 * Normaliza la sesión de pago. Sin `sessionId` ni un script http(s) del
 * proveedor no hay forma de abrir el checkout: el cliente falla en vez de
 * fingir un cobro o mostrar una sesión que no se puede usar.
 */
export function normalizeCardPaymentResult(data: unknown): CardPaymentResult {
  if (!data || typeof data !== 'object') {
    throw checkoutError(
      'EVENT_CHECKOUT_CONTRACT_INVALID',
      'La API devolvió una sesión de pago inválida.',
    );
  }

  const value = data as Partial<CardPaymentResult> & {
    checkout?: Partial<CardPaymentResult['checkout']>;
  };
  const checkoutScriptUrl = safeCheckoutUrl(value.checkout?.checkoutScriptUrl);
  const sessionId = value.checkout?.sessionId;

  if (typeof sessionId !== 'string' || sessionId === '' || !checkoutScriptUrl) {
    throw checkoutError(
      'EVENT_CHECKOUT_SESSION_INVALID',
      'La API devolvió una sesión de pago sin checkout del proveedor.',
    );
  }

  if (
    typeof value.paymentId !== 'string' ||
    typeof value.reference !== 'string' ||
    typeof value.status !== 'string' ||
    typeof value.amountMinor !== 'string' ||
    typeof value.currency !== 'string'
  ) {
    throw checkoutError(
      'EVENT_CHECKOUT_CONTRACT_INVALID',
      'La API devolvió un checkout sin importe de referencia.',
    );
  }

  return {
    paymentId: value.paymentId,
    reference: value.reference,
    status: value.status,
    amountMinor: value.amountMinor,
    currency: value.currency,
    checkout: {
      sessionId,
      checkoutScriptUrl,
      testMode: value.checkout?.testMode === true,
    },
  };
}

export function fetchMyRegistrations(): Promise<MyRegistration[]> {
  return requestForCurrentSession<MyRegistration[]>('/me/eventos/inscripciones');
}
