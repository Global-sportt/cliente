import { ApiError, requestForCurrentSession } from './client';

/**
 * Convocatorias de `api-cu-planes`.
 *
 * Dos proyecciones del mismo recurso:
 *
 * - listado `GET /calls` (`CallSummaryResponse`): sin datos personales, con
 *   `joinedByMe`/`organizedByMe` del solicitante;
 * - detalle `GET /calls/:callId` y respuestas de alta/unión (`CallResponse`):
 *   incluye `bookingId`, `createdByUserId` y los `participants`.
 *
 * Los cupos y el estado los decide el servidor; el cliente no los recalcula.
 */
export type CallStatus = 'open' | 'closed' | 'cancelled';

export interface CallParticipant {
  userId: string;
  joinedAt: string;
}

export interface Call {
  id: string;
  establishmentId: string;
  description: string;
  slots: number;
  status: CallStatus;
  joinedCount: number;
  remainingSlots: number;
  createdAt: string;
  /** Solo en el listado: describe al solicitante, nunca a terceros. */
  joinedByMe?: boolean;
  organizedByMe?: boolean;
  /** Solo en el detalle y en las respuestas de alta/unión. */
  bookingId?: string;
  createdByUserId?: string;
  participants?: CallParticipant[];
}

export interface CallPage {
  items: Call[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface CallInput {
  description: string;
  slots: number;
}

export interface CallListQuery {
  limit?: number;
  cursor?: string;
  establishmentId?: string;
}

/** Cupos que acepta el API (`CreateCallDto`). */
export const CALL_SLOTS_MIN = 1;
export const CALL_SLOTS_MAX = 50;
export const CALL_DESCRIPTION_MIN = 10;
export const CALL_DESCRIPTION_MAX = 1000;
/** `limit` del listado: 1–50, 20 por defecto. */
export const CALLS_LIST_MAX_LIMIT = 50;
export const CALLS_LIST_DEFAULT_LIMIT = 20;

export const callKeys = {
  list: () => ['calls', 'list'] as const,
  detail: (callId: string) => ['calls', 'detail', callId] as const,
  byBooking: (bookingId: string) => ['calls', 'booking', bookingId] as const,
};

function contractError(code: string, message: string): ApiError {
  return new ApiError(502, { status: 502, code, message });
}

const STATUSES: ReadonlySet<string> = new Set(['open', 'closed', 'cancelled']);

export function normalizeCall(value: unknown): Call | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<Call>;

  if (
    typeof row.id !== 'string' ||
    typeof row.description !== 'string' ||
    typeof row.slots !== 'number' ||
    typeof row.status !== 'string' ||
    !STATUSES.has(row.status)
  ) {
    return null;
  }

  const participants = Array.isArray(row.participants)
    ? row.participants
        .filter(
          (participant): participant is CallParticipant =>
            Boolean(participant) &&
            typeof participant.userId === 'string' &&
            typeof participant.joinedAt === 'string',
        )
        .map((participant) => ({
          userId: participant.userId,
          joinedAt: participant.joinedAt,
        }))
    : undefined;

  const joinedCount =
    typeof row.joinedCount === 'number'
      ? row.joinedCount
      : (participants?.length ?? 0);
  const remainingSlots =
    typeof row.remainingSlots === 'number'
      ? row.remainingSlots
      : Math.max(row.slots - joinedCount, 0);

  return {
    id: row.id,
    establishmentId:
      typeof row.establishmentId === 'string' ? row.establishmentId : '',
    description: row.description,
    slots: row.slots,
    status: row.status as CallStatus,
    joinedCount,
    remainingSlots,
    createdAt: typeof row.createdAt === 'string' ? row.createdAt : '',
    ...(typeof row.joinedByMe === 'boolean'
      ? { joinedByMe: row.joinedByMe }
      : {}),
    ...(typeof row.organizedByMe === 'boolean'
      ? { organizedByMe: row.organizedByMe }
      : {}),
    ...(typeof row.bookingId === 'string' ? { bookingId: row.bookingId } : {}),
    ...(typeof row.createdByUserId === 'string'
      ? { createdByUserId: row.createdByUserId }
      : {}),
    ...(participants ? { participants } : {}),
  };
}

/** Página de convocatorias: `{ items, nextCursor, hasMore }` o array suelto. */
export function normalizeCallPage(data: unknown): CallPage {
  const rawItems = Array.isArray(data)
    ? data
    : data && typeof data === 'object' && Array.isArray((data as CallPage).items)
      ? (data as CallPage).items
      : null;

  if (!rawItems) {
    throw contractError(
      'CALLS_LIST_CONTRACT_INVALID',
      'El API devolvió un listado de convocatorias inválido.',
    );
  }

  const items = rawItems
    .map(normalizeCall)
    .filter((item): item is Call => item !== null);

  if (Array.isArray(data)) {
    return { items, nextCursor: null, hasMore: false };
  }

  const page = data as Partial<CallPage>;
  return {
    items,
    nextCursor: typeof page.nextCursor === 'string' ? page.nextCursor : null,
    hasMore: Boolean(page.hasMore),
  };
}

/** `GET /calls`: solo convocatorias abiertas, con el estado del solicitante. */
export async function fetchCalls(
  query: CallListQuery = {},
): Promise<CallPage> {
  return normalizeCallPage(
    await requestForCurrentSession<unknown>('/calls', {
      params: {
        limit: query.limit,
        cursor: query.cursor,
        establishmentId: query.establishmentId,
      },
    }),
  );
}

/** `GET /calls/:callId`: detalle visible para cualquier usuario con sesión. */
export async function fetchCall(callId: string): Promise<Call> {
  return toCall(
    await requestForCurrentSession<unknown>(`/calls/${encodeURIComponent(callId)}`),
  );
}

/**
 * `POST /me/bookings/:bookingId/call`: lanza la convocatoria de una reserva
 * propia. El plan y el rol los valida el servidor antes del controlador.
 */
export async function createCall(
  bookingId: string,
  input: CallInput,
): Promise<Call> {
  return toCall(
    await requestForCurrentSession<unknown>(
      `/me/bookings/${encodeURIComponent(bookingId)}/call`,
      { method: 'POST', data: input },
    ),
  );
}

/** `POST /calls/:callId/join`: adhesión idempotente en la negación (409). */
export async function joinCall(callId: string): Promise<Call> {
  return toCall(
    await requestForCurrentSession<unknown>(
      `/calls/${encodeURIComponent(callId)}/join`,
      { method: 'POST', data: {} },
    ),
  );
}

function toCall(data: unknown): Call {
  const call = normalizeCall(data);
  if (!call) {
    throw contractError(
      'CALL_CONTRACT_INVALID',
      'El API no devolvió la convocatoria.',
    );
  }
  return call;
}

/**
 * Copy de los errores del API de convocatorias.
 *
 * Un 5xx no muestra el mensaje del servidor: el cliente HTTP cae a
 * `statusText` cuando el cuerpo no es JSON y el usuario acabaría leyendo
 * "Internal Server Error". Cada código conocido tiene su frase; el resto usa
 * una genérica según la acción.
 */
export function callErrorMessage(
  error: unknown,
  action: 'list' | 'create' | 'join',
): string {
  if (!(error instanceof ApiError)) {
    return action === 'list'
      ? 'No pudimos cargar las convocatorias. Intenta de nuevo.'
      : 'No pudimos completar la solicitud. Intenta de nuevo.';
  }

  if (error.status === 0) {
    return 'No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.';
  }

  if (error.status === 401) {
    return 'Tu sesión expiró. Vuelve a iniciar sesión.';
  }

  if (error.status >= 500) {
    return 'El servidor no respondió correctamente. Intenta de nuevo en unos minutos.';
  }

  switch (error.code) {
    case 'CAPABILITY_DENIED':
      return 'El plan de esta sede no incluye convocatorias.';
    case 'CALL_ALREADY_EXISTS':
      return 'Esa reserva ya tiene una convocatoria.';
    case 'CALL_BOOKING_NOT_CONFIRMED':
      return 'Solo se puede convocar desde una reserva confirmada.';
    case 'BOOKING_NOT_FOUND':
      return 'Esa reserva no está entre las tuyas.';
    case 'CALL_ALREADY_JOINED':
      return 'Ya estás anotado en esta convocatoria.';
    case 'CALL_FULL':
      return 'Ya no quedan cupos.';
    case 'CALL_NOT_OPEN':
      return 'La convocatoria ya cerró.';
    case 'CALL_ORGANIZER_CANNOT_JOIN':
      return 'Esta convocatoria la lanzaste tú.';
    case 'CALL_NOT_FOUND':
      return 'Esa convocatoria ya no existe.';
    case 'VALIDATION_ERROR':
      return 'Revisa la descripción y los cupos.';
    default:
      break;
  }

  if (error.status === 403) {
    return action === 'list'
      ? 'Tu rol no permite ver las convocatorias.'
      : 'Tu rol no permite esta acción en la sede.';
  }

  return action === 'list'
    ? 'No pudimos cargar las convocatorias. Intenta de nuevo.'
    : 'No pudimos completar la solicitud. Intenta de nuevo.';
}
