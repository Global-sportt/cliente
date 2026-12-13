/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout } from './client';
import {
  createCompetition,
  createMatch,
  createScheduleBlock,
  createTeam,
  deleteScheduleBlock,
  fetchCalendar,
  fetchCompetition,
  fetchCompetitions,
  fetchMatches,
  fetchMyRegistrations,
  fetchPlayerCompetition,
  fetchPlayerCompetitions,
  fetchPlayerTeams,
  fetchRegistrations,
  fetchSports,
  fetchStandings,
  fetchTeamJoinRequests,
  joinTeam,
  normalizeCardPaymentResult,
  payRegistration,
  registerIndividual,
  registerMatchResult,
  resolveTeamJoinRequest,
  scheduleConflict,
  startRegistrationCardPayment,
  updateCompetition,
  updateRegistrationStatus,
  updateScheduleBlock,
} from './eventos';
import { installTransport, type TransportReply } from './testTransport';
import { PREVIEW_USER } from '../auth/routePreview';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport(() => ({ status: 200, data: {} }));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('eventos API de la sede', () => {
  it('lista competencias con filtros en la query', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchCompetitions('est-1', { status: 'published', sportCode: 'futbol' });

    expect(transport.requests[0].url).toBe('/establishments/est-1/eventos/competencias');
    expect(transport.requests[0].params).toEqual({
      status: 'published',
      sportCode: 'futbol',
    });
  });

  it('crea la competencia con el cuerpo tal cual', async () => {
    transport.setHandler(() => ({ status: 201, data: { id: 'c1' } }));

    await createCompetition('est-1', {
      name: 'Copa',
      sportId: 'sport-1',
      modality: 'teams',
      registrationFeeMinor: 50000,
      currency: 'COP',
    });

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/est-1/eventos/competencias');
    expect(request.method).toBe('post');
    expect(JSON.parse(request.data)).toMatchObject({
      name: 'Copa',
      registrationFeeMinor: 50000,
    });
  });

  it('lista inscripciones con límite', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchRegistrations('est-1', 'c1', { limit: 100 });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/inscripciones',
    );
    expect(transport.requests[0].params).toEqual({ limit: 100 });
  });

  it('cambia el estado de una inscripción', async () => {
    transport.setHandler(() => ({ status: 200, data: { status: 'confirmed' } }));

    await updateRegistrationStatus('est-1', 'c1', 'r1', 'confirmed');

    const request = transport.requests[0];
    expect(request.url).toBe(
      '/establishments/est-1/eventos/competencias/c1/inscripciones/r1/estado',
    );
    expect(request.method).toBe('patch');
    expect(JSON.parse(request.data)).toEqual({ status: 'confirmed' });
  });

  it('registra el pago manual y rechaza tarjeta en el cliente', async () => {
    transport.setHandler(() => ({ status: 201, data: { status: 'confirmed' } }));

    await payRegistration('est-1', 'c1', 'r1', 'transfer');

    const request = transport.requests[0];
    expect(request.url).toBe(
      '/establishments/est-1/eventos/competencias/c1/inscripciones/r1/pago',
    );
    expect(JSON.parse(request.data)).toEqual({ method: 'transfer' });
  });

  it('registra el resultado con goles o sets', async () => {
    transport.setHandler(() => ({ status: 201, data: { id: 'm1' } }));

    await registerMatchResult('est-1', 'c1', 'm1', {
      homeScore: 2,
      awayScore: 1,
      homeGames: 6,
      awayGames: 4,
    });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/partidos/m1/resultado',
    );
    expect(JSON.parse(transport.requests[0].data)).toMatchObject({
      homeScore: 2,
      homeGames: 6,
    });
  });

  it('consulta la tabla de posiciones', async () => {
    transport.setHandler(() => ({ status: 200, data: { rows: [] } }));

    await fetchStandings('est-1', 'c1');

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/tabla',
    );
  });
});

describe('eventos API del calendario', () => {
  it('lista bloques con el rango pedido', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchCalendar('est-1', 'c1', {
      from: '2027-01-01T00:00:00.000Z',
      to: '2027-01-31T00:00:00.000Z',
    });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/calendario',
    );
    expect(transport.requests[0].params).toMatchObject({
      from: '2027-01-01T00:00:00.000Z',
    });
  });

  it('crea y libera un bloque', async () => {
    transport.setHandler(() => ({ status: 201, data: { id: 'block-1' } }));

    await createScheduleBlock('est-1', 'c1', 'm1', {
      establishmentId: 'est-2',
      spaceId: 'space-9',
      startsAt: '2027-03-05T10:00:00.000Z',
      endsAt: '2027-03-05T11:30:00.000Z',
    });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/partidos/m1/bloque',
    );
    expect(JSON.parse(transport.requests[0].data)).toMatchObject({
      establishmentId: 'est-2',
      spaceId: 'space-9',
    });

    transport.setHandler(() => ({ status: 204 }));
    await deleteScheduleBlock('est-1', 'c1', 'block-1');
    expect(transport.requests[1].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/calendario/block-1',
    );
    expect(transport.requests[1].method).toBe('delete');
  });

  it('extrae el detalle del 409 y lo ignora en otros errores', async () => {
    const conflict = {
      spaceId: 'space-9',
      startsAt: '2027-03-05T10:00:00.000Z',
      endsAt: '2027-03-05T11:30:00.000Z',
      occupiedBy: 'booking',
      occupyingBookingId: 'bk-1',
      occupyingMatchId: null,
      occupyingStartsAt: '2027-03-05T10:30:00.000Z',
      occupyingEndsAt: '2027-03-05T11:00:00.000Z',
      occupyingPublicCode: 'BK1',
    };
    transport.setHandler(() => ({
      status: 409,
      data: {
        statusCode: 409,
        code: 'SCHEDULE_CONFLICT',
        message: 'La franja está ocupada.',
        details: conflict,
      },
    }));

    await expect(
      createScheduleBlock('est-1', 'c1', 'm1', {
        establishmentId: 'est-1',
        spaceId: 'space-9',
        startsAt: '2027-03-05T10:00:00.000Z',
        endsAt: '2027-03-05T11:30:00.000Z',
      }),
    ).rejects.toBeInstanceOf(ApiError);

    try {
      await createScheduleBlock('est-1', 'c1', 'm1', {
        establishmentId: 'est-1',
        spaceId: 'space-9',
        startsAt: '2027-03-05T10:00:00.000Z',
        endsAt: '2027-03-05T11:30:00.000Z',
      });
    } catch (error) {
      expect(scheduleConflict(error)).toMatchObject({
        occupiedBy: 'booking',
        occupyingPublicCode: 'BK1',
      });
    }

    expect(scheduleConflict(new Error('otro'))).toBeNull();
  });
});

describe('eventos API del jugador', () => {
  it('pide las competencias publicadas de la sede', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchPlayerCompetitions('est-1', 'padel');

    expect(transport.requests[0].url).toBe('/eventos/competencias');
    expect(transport.requests[0].params).toEqual({
      establishmentId: 'est-1',
      sportCode: 'padel',
    });
  });

  it('sin deporte no envía el filtro sportCode', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchPlayerCompetitions('est-1');

    expect(transport.requests[0].params).toEqual({ establishmentId: 'est-1' });
  });

  it('consulta detalle, equipos y solicitudes de ingreso', async () => {
    transport.setHandler(() => ({ status: 200, data: {} }));

    await fetchPlayerCompetition('comp/1');
    await fetchPlayerTeams('comp/1');
    await fetchTeamJoinRequests('team/1');
    await fetchTeamJoinRequests('team/1', 'approved');

    expect(transport.requests.map((r) => [r.method, r.url])).toEqual([
      ['get', '/eventos/competencias/comp%2F1'],
      ['get', '/eventos/competencias/comp%2F1/equipos'],
      ['get', '/eventos/equipos/team%2F1/solicitudes'],
      ['get', '/eventos/equipos/team%2F1/solicitudes'],
    ]);
    expect(transport.requests[2].params).toEqual({ status: 'pending' });
    expect(transport.requests[3].params).toEqual({ status: 'approved' });
  });

  it('crea equipo, se une y resuelve solicitudes con su cuerpo', async () => {
    transport.setHandler(() => ({ status: 201, data: {} }));

    await createTeam('comp-1', { name: 'Los Tigres', visibility: 'private' });
    await joinTeam('team-1');
    await resolveTeamJoinRequest('team-1', 'req-1', 'rejected');

    expect(JSON.parse(transport.requests[0].data)).toEqual({
      name: 'Los Tigres',
      visibility: 'private',
    });
    expect(transport.requests[1].method).toBe('post');
    expect(transport.requests[1].data).toBeUndefined();
    expect(transport.requests[2].method).toBe('patch');
    expect(JSON.parse(transport.requests[2].data)).toEqual({ status: 'rejected' });
  });

  it('inscribe individualmente, inicia el pago y lista mis inscripciones', async () => {
    transport.setHandler((request) =>
      request.url?.includes('pago-davipay')
        ? {
            status: 201,
            data: {
              paymentId: 'p1',
              reference: 'evt_1',
              status: 'pending',
              amountMinor: '50000',
              currency: 'COP',
              checkout: {
                sessionId: 'sess-1',
                checkoutScriptUrl: 'https://checkout.davipay.test/checkout.js',
                testMode: true,
              },
            },
          }
        : { status: 201, data: {} },
    );

    await registerIndividual('comp-1');
    await startRegistrationCardPayment('reg-1');
    await fetchMyRegistrations();

    expect(JSON.parse(transport.requests[0].data)).toEqual({});
    expect(transport.requests[1].url).toBe('/eventos/inscripciones/reg-1/pago-davipay');
    expect(transport.requests[2].url).toBe('/me/eventos/inscripciones');
  });
});

describe('eventos API de la sede (lecturas y ediciones)', () => {
  it('lista los deportes de la sede', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchSports('est-1');

    expect(transport.requests[0].url).toBe('/establishments/est-1/eventos/deportes');
  });

  it('consulta y edita una competencia por id codificado', async () => {
    transport.setHandler(() => ({ status: 200, data: {} }));

    await fetchCompetition('est-1', 'c/1');
    await updateCompetition('est-1', 'c/1', { status: 'published' });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c%2F1',
    );
    expect(transport.requests[1].method).toBe('patch');
    expect(JSON.parse(transport.requests[1].data)).toEqual({ status: 'published' });
  });

  it('lista y crea partidos con filtros y cuerpo', async () => {
    transport.setHandler(() => ({ status: 201, data: {} }));

    await fetchMatches('est-1', 'c1', { groupId: 'g1', status: 'scheduled' });
    await createMatch('est-1', 'c1', {
      homeRegistrationId: 'r1',
      awayRegistrationId: 'r2',
      scheduledAt: '2026-12-20T15:00:00.000Z',
    });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/partidos',
    );
    expect(transport.requests[0].params).toEqual({ groupId: 'g1', status: 'scheduled' });
    expect(transport.requests[1].method).toBe('post');
  });

  it('reprograma un bloque del calendario con PATCH', async () => {
    transport.setHandler(() => ({ status: 200, data: {} }));

    await updateScheduleBlock('est-1', 'c1', 'b/1', {
      startsAt: '2026-12-20T15:00:00.000Z',
    });

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/calendario/b%2F1',
    );
    expect(transport.requests[0].method).toBe('patch');
  });
});

describe('eventos API: sesión de pago DaviPay', () => {
  const checkout = {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'https://checkout.davipay.test/checkout.js',
    testMode: true,
  };
  const payment = {
    paymentId: 'p1',
    reference: 'evt_1',
    status: 'pending',
    amountMinor: '50000',
    currency: 'COP',
    checkout,
  };

  it('acepta el contrato real: sessionId + checkoutScriptUrl + testMode', async () => {
    transport.setHandler(() => ({ status: 201, data: payment }));

    const result = await startRegistrationCardPayment('reg/1');

    expect(transport.requests[0].url).toBe(
      '/eventos/inscripciones/reg%2F1/pago-davipay',
    );
    expect(result).toEqual(payment);
  });

  function failureOf(run: () => unknown): unknown {
    try {
      run();
    } catch (error) {
      return error;
    }
    throw new Error('Se esperaba un fallo de contrato');
  }

  it('sin script del proveedor falla en vez de inventar el cobro', () => {
    expect(
      failureOf(() =>
        normalizeCardPaymentResult({ ...payment, checkout: { sessionId: 's' } } as never),
      ),
    ).toMatchObject({ status: 502, problem: { code: 'EVENT_CHECKOUT_SESSION_INVALID' } });
  });

  it('rechaza un script que no es http(s)', () => {
    expect(
      failureOf(() =>
        normalizeCardPaymentResult({
          ...payment,
          checkout: { ...checkout, checkoutScriptUrl: 'javascript:alert(1)' },
        } as never),
      ),
    ).toMatchObject({ status: 502, problem: { code: 'EVENT_CHECKOUT_SESSION_INVALID' } });
  });

  it('exige la referencia y el importe del pago', () => {
    expect(
      failureOf(() =>
        normalizeCardPaymentResult({ ...payment, reference: undefined } as never),
      ),
    ).toMatchObject({ status: 502, problem: { code: 'EVENT_CHECKOUT_CONTRACT_INVALID' } });
    expect(failureOf(() => normalizeCardPaymentResult(null))).toMatchObject({
      status: 502,
      problem: { code: 'EVENT_CHECKOUT_CONTRACT_INVALID' },
    });
  });

  it('propaga el 409 de una inscripción ya pagada', async () => {
    transport.setHandler(() => ({
      status: 409,
      data: { statusCode: 409, code: 'REGISTRATION_ALREADY_PAID', message: 'Pagada.' },
    }));

    await expect(startRegistrationCardPayment('r1')).rejects.toMatchObject({
      status: 409,
      code: 'REGISTRATION_ALREADY_PAID',
    });
  });
});

describe('eventos API del jugador: sesión', () => {
  it('descarta la operación si la cuenta cambia mientras espera', async () => {
    let sendReply!: (reply: TransportReply) => void;
    const reply = new Promise<TransportReply>((resolve) => {
      sendReply = resolve;
    });
    let markSent!: () => void;
    const sent = new Promise<void>((resolve) => {
      markSent = resolve;
    });
    let userId = 'first';
    transport.setHandler(({ url, method }) => {
      if (url === '/auth/login') {
        return {
          status: 200,
          data: { user: { ...PREVIEW_USER, id: userId }, accessToken: userId },
        };
      }
      if (url === '/auth/logout') return { status: 204 };
      if (url === '/eventos/competencias/c1/inscripciones' && method === 'post') {
        markSent();
        return reply;
      }
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    await login('first@example.test', 'password');
    try {
      const registration = registerIndividual('c1');
      const result = expect(registration).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      await sent;
      userId = 'second';
      await login('second@example.test', 'password');
      sendReply({ status: 201, data: { id: 'r-1', status: 'confirmed' } });
      await result;
      expect(transport.requests.map(({ url }) => url)).toEqual([
        '/auth/login',
        '/eventos/competencias/c1/inscripciones',
        '/auth/login',
      ]);
    } finally {
      await logout();
    }
  });
});
