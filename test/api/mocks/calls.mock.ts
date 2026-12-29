import { ApiError } from '../../../src/api/client';

export const summary = {
  id: 'call-1',
  establishmentId: 'est-1',
  description: 'Faltan dos para el sábado.',
  slots: 2,
  status: 'open',
  joinedCount: 1,
  remainingSlots: 1,
  createdAt: '2026-12-10T10:00:00.000Z',
  joinedByMe: true,
  organizedByMe: false,
};

export const detail = {
  id: 'call-1',
  establishmentId: 'est-1',
  bookingId: 'booking-1',
  createdByUserId: 'player-1',
  description: 'Faltan dos para el sábado.',
  slots: 2,
  status: 'open',
  joinedCount: 0,
  remainingSlots: 2,
  createdAt: '2026-12-10T10:00:00.000Z',
  participants: [{ userId: 'player-2', joinedAt: '2026-12-10T11:00:00.000Z' }],
};

export function failure(status: number, code: string): ApiError {
  return new ApiError(status, { status, code, message: 'x' });
}

export const makeArchivedNormalizeCall = () => ({ ...summary, status: 'archived' as const });

export const makeCallInput = () => ({ ...summary, slots: '2' });

export const makeCallPageInput = () => ({ items: [summary, null], nextCursor: 'c-2', hasMore: true });

export const makeCallPageInput2 = () => ({ items: 'no' });

export const makeHttp200Items = () => ({
  status: 200,
  data: { items: [summary], nextCursor: null, hasMore: false },
});

export const makeCallsInput = () => ({ limit: 50 });

export const makeHttp201Detail = () => ({ status: 201, data: detail });

export const mockBookingId = 'booking-1';

export const makeCallInput2 = () => ({
  description: detail.description,
  slots: 2,
});

export const makeHttp200Response = () => ({
  status: 200,
  data: { ...detail, joinedCount: 1, remainingSlots: 1 },
});

export const mockJoinCall = 'call-1';

export const makeCallFullError = () => ({
  status: 409,
  data: { status: 409, code: 'CALL_FULL' as const, message: 'Sin cupos.' },
});

export const makeCodes = (): Array<[string, string]> => ([
  ['CALL_ALREADY_EXISTS', 'ya tiene una convocatoria'],
  ['CALL_BOOKING_NOT_CONFIRMED', 'reserva confirmada'],
  ['CALL_ALREADY_JOINED', 'Ya estás anotado'],
  ['CALL_FULL', 'Ya no quedan cupos'],
  ['CALL_ORGANIZER_CANNOT_JOIN', 'la lanzaste tú'],
  ['CAPABILITY_DENIED', 'no incluye convocatorias'],
]);

export const makeErrorError = () => ({
  status: 502,
  code: 'ERROR' as const,
  message: 'Bad Gateway',
});

export const makeHttp200Detail = () => ({ status: 200, data: detail });

export const mockFetchCall = 'call/1';

export const makeHttp200Id = () => ({ status: 200, data: { id: 'call-1' } });

export const makeCases = (): Array<[string, string]> => ([
  ['CAPABILITY_DENIED', 'plan'],
  ['CALL_ALREADY_EXISTS', 'ya tiene una convocatoria'],
  ['CALL_BOOKING_NOT_CONFIRMED', 'reserva confirmada'],
  ['BOOKING_NOT_FOUND', 'no está entre las tuyas'],
  ['CALL_ALREADY_JOINED', 'Ya estás anotado'],
  ['CALL_FULL', 'no quedan cupos'],
  ['CALL_NOT_OPEN', 'ya cerró'],
  ['CALL_ORGANIZER_CANNOT_JOIN', 'la lanzaste tú'],
  ['CALL_NOT_FOUND', 'ya no existe'],
  ['VALIDATION_ERROR', 'descripción y los cupos'],
]);

export const makeHttp204Response = () => ({ status: 204 });

export const mockEmail = 'second@example.test';

export const mockPassword = 'password';

export const mockEmail2 = 'first@example.test';

export const makeCallInput3 = () => ({ description: detail.description, slots: 2 });

export const sampleData = {
  message: 'x',
  join: 'join',
  list: 'list',
  create: 'create',
  failureValue: 409,
  failureValue2: 403,
  permissionDenied: 'PERMISSION_DENIED',
  zero: 0,
  network: 'NETWORK',
  failureValue3: 401,
  unauthorized: 'UNAUTHORIZED',
  failureValue4: 502,
  badGateway: 'BAD_GATEWAY',
  failureValue5: 418,
  teapot: 'TEAPOT',
} as const;
