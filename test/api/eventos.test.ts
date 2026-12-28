/** @vitest-environment node */
import {
  sampleData,
  makeHttp200Response,
  makeHttp200Response2,
  mockEstablishmentId,
  makePublishedFetchCompetitions,
  makeHttp201Id,
  makeCompetitionInput,
  mockFetchRegistrations,
  makeRegistrationsInput,
  makeConfirmedStatus,
  mockUpdateRegistrationStatus,
  mockUpdateRegistrationStatus2,
  makeConfirmedStatus2,
  makeHttp201Id2,
  makeRegisterMatchResult,
  makeHttp200Rows,
  makeCalendarInput,
  makeHttp201Id3,
  mockCreateScheduleBlock,
  makeScheduleBlockInput,
  makeHttp204Response,
  mockBlockId,
  makeConflict,
  mockCode,
  makeScheduleBlockInput2,
  mockFetchPlayerCompetitions,
  mockFetchPlayerCompetition,
  mockFetchTeamJoinRequests,
  mockFetchTeamJoinRequests2,
  makeHttp201Response,
  mockCompId,
  makeTeamInput,
  mockJoinTeam,
  mockResolveTeamJoinRequest,
  makePendingStatus,
  mockRegId,
  mockFetchCompetition,
  makePublishedUpdateCompetition,
  makeScheduledFetchMatches,
  makeMatchInput,
  mockUpdateScheduleBlock,
  makeScheduleBlockInput3,
  makeCheckout,
  mockPaymentId,
  mockReference,
  makeCheckout2,
  mockCheckoutScriptUrl,
  makeRegistrationAlreadyPaidError,
  mockEmail,
  mockPassword,
  mockEmail2,
  makeConfirmedSendReply,
} from './mocks/eventos.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, login, logout } from '../../src/api/client';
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
} from '../../src/api/eventos';
import { installTransport, type TransportReply } from './mocks/testTransport.mock';
import { PREVIEW_USER } from '../../src/auth/routePreview';

let transport: ReturnType<typeof installTransport>;

beforeEach(() => {
  vi.stubGlobal('document', { cookie: '' });
  transport = installTransport(() => (makeHttp200Response()));
});

afterEach(() => {
  transport.restore();
  vi.unstubAllGlobals();
});

describe('eventos API de la sede', () => {
  it('lista competencias con filtros en la query', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchCompetitions(mockEstablishmentId, makePublishedFetchCompetitions());

    expect(transport.requests[0].url).toBe('/establishments/est-1/eventos/competencias');
    expect(transport.requests[0].params).toEqual({
      status: 'published',
      sportCode: 'futbol',
    });
  });

  it('crea la competencia con el cuerpo tal cual', async () => {
    transport.setHandler(() => (makeHttp201Id()));

    await createCompetition(mockEstablishmentId, makeCompetitionInput());

    const request = transport.requests[0];
    expect(request.url).toBe('/establishments/est-1/eventos/competencias');
    expect(request.method).toBe('post');
    expect(JSON.parse(request.data)).toMatchObject({
      name: 'Copa',
      registrationFeeMinor: 50000,
    });
  });

  it('lista inscripciones con límite', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchRegistrations(mockEstablishmentId, mockFetchRegistrations, makeRegistrationsInput());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/inscripciones',
    );
    expect(transport.requests[0].params).toEqual({ limit: 100 });
  });

  it('cambia el estado de una inscripción', async () => {
    transport.setHandler(() => (makeConfirmedStatus()));

    await updateRegistrationStatus(mockEstablishmentId, mockFetchRegistrations, mockUpdateRegistrationStatus, mockUpdateRegistrationStatus2);

    const request = transport.requests[0];
    expect(request.url).toBe(
      '/establishments/est-1/eventos/competencias/c1/inscripciones/r1/estado',
    );
    expect(request.method).toBe('patch');
    expect(JSON.parse(request.data)).toEqual({ status: 'confirmed' });
  });

  it('registra el pago manual y rechaza tarjeta en el cliente', async () => {
    transport.setHandler(() => (makeConfirmedStatus2()));

    await payRegistration(mockEstablishmentId, sampleData.c1Id, sampleData.r1Id, sampleData.transfer);

    const request = transport.requests[0];
    expect(request.url).toBe(
      '/establishments/est-1/eventos/competencias/c1/inscripciones/r1/pago',
    );
    expect(JSON.parse(request.data)).toEqual({ method: 'transfer' });
  });

  it('registra el resultado con goles o sets', async () => {
    transport.setHandler(() => (makeHttp201Id2()));

    await registerMatchResult(mockEstablishmentId, sampleData.c1Id, sampleData.m1Id, makeRegisterMatchResult());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/partidos/m1/resultado',
    );
    expect(JSON.parse(transport.requests[0].data)).toMatchObject({
      homeScore: 2,
      homeGames: 6,
    });
  });

  it('consulta la tabla de posiciones', async () => {
    transport.setHandler(() => (makeHttp200Rows()));

    await fetchStandings(mockEstablishmentId, mockFetchRegistrations);

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/tabla',
    );
  });
});

describe('eventos API del calendario', () => {
  it('lista bloques con el rango pedido', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchCalendar(mockEstablishmentId, mockFetchRegistrations, makeCalendarInput());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/calendario',
    );
    expect(transport.requests[0].params).toMatchObject({
      from: '2027-01-01T00:00:00.000Z',
    });
  });

  it('crea y libera un bloque', async () => {
    transport.setHandler(() => (makeHttp201Id3()));

    await createScheduleBlock(mockEstablishmentId, mockFetchRegistrations, mockCreateScheduleBlock, makeScheduleBlockInput());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/partidos/m1/bloque',
    );
    expect(JSON.parse(transport.requests[0].data)).toMatchObject({
      establishmentId: 'est-2',
      spaceId: 'space-9',
    });

    transport.setHandler(() => (makeHttp204Response()));
    await deleteScheduleBlock(mockEstablishmentId, mockFetchRegistrations, mockBlockId);
    expect(transport.requests[1].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/calendario/block-1',
    );
    expect(transport.requests[1].method).toBe('delete');
  });

  it('extrae el detalle del 409 y lo ignora en otros errores', async () => {
    const conflict = makeConflict();
    transport.setHandler(() => ({
      status: 409,
      data: {
        statusCode: 409,
        code: mockCode,
        message: sampleData.message,
        details: conflict,
      },
    }));

    await expect(
      createScheduleBlock(mockEstablishmentId, mockFetchRegistrations, mockCreateScheduleBlock, makeScheduleBlockInput2()),
    ).rejects.toBeInstanceOf(ApiError);

    try {
      await createScheduleBlock(mockEstablishmentId, mockFetchRegistrations, mockCreateScheduleBlock, makeScheduleBlockInput2());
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
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchPlayerCompetitions(mockEstablishmentId, mockFetchPlayerCompetitions);

    expect(transport.requests[0].url).toBe('/eventos/competencias');
    expect(transport.requests[0].params).toEqual({
      establishmentId: 'est-1',
      sportCode: 'padel',
    });
  });

  it('sin deporte no envía el filtro sportCode', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchPlayerCompetitions(mockEstablishmentId);

    expect(transport.requests[0].params).toEqual({ establishmentId: 'est-1' });
  });

  it('consulta detalle, equipos y solicitudes de ingreso', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    await fetchPlayerCompetition(mockFetchPlayerCompetition);
    await fetchPlayerTeams(mockFetchPlayerCompetition);
    await fetchTeamJoinRequests(mockFetchTeamJoinRequests);
    await fetchTeamJoinRequests(mockFetchTeamJoinRequests, mockFetchTeamJoinRequests2);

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
    transport.setHandler(() => (makeHttp201Response()));

    await createTeam(mockCompId, makeTeamInput());
    await joinTeam(mockJoinTeam);
    await resolveTeamJoinRequest(mockJoinTeam, mockResolveTeamJoinRequest, sampleData.rejected);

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
        ? makePendingStatus()
        : makeHttp201Response(),
    );

    await registerIndividual(mockCompId);
    await startRegistrationCardPayment(mockRegId);
    await fetchMyRegistrations();

    expect(JSON.parse(transport.requests[0].data)).toEqual({});
    expect(transport.requests[1].url).toBe('/eventos/inscripciones/reg-1/pago-davipay');
    expect(transport.requests[2].url).toBe('/me/eventos/inscripciones');
  });
});

describe('eventos API de la sede (lecturas y ediciones)', () => {
  it('lista los deportes de la sede', async () => {
    transport.setHandler(() => (makeHttp200Response2()));

    await fetchSports(mockEstablishmentId);

    expect(transport.requests[0].url).toBe('/establishments/est-1/eventos/deportes');
  });

  it('consulta y edita una competencia por id codificado', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    await fetchCompetition(mockEstablishmentId, mockFetchCompetition);
    await updateCompetition(mockEstablishmentId, mockFetchCompetition, makePublishedUpdateCompetition());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c%2F1',
    );
    expect(transport.requests[1].method).toBe('patch');
    expect(JSON.parse(transport.requests[1].data)).toEqual({ status: 'published' });
  });

  it('lista y crea partidos con filtros y cuerpo', async () => {
    transport.setHandler(() => (makeHttp201Response()));

    await fetchMatches(mockEstablishmentId, mockFetchRegistrations, makeScheduledFetchMatches());
    await createMatch(mockEstablishmentId, mockFetchRegistrations, makeMatchInput());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/partidos',
    );
    expect(transport.requests[0].params).toEqual({ groupId: 'g1', status: 'scheduled' });
    expect(transport.requests[1].method).toBe('post');
  });

  it('reprograma un bloque del calendario con PATCH', async () => {
    transport.setHandler(() => (makeHttp200Response()));

    await updateScheduleBlock(mockEstablishmentId, mockFetchRegistrations, mockUpdateScheduleBlock, makeScheduleBlockInput3());

    expect(transport.requests[0].url).toBe(
      '/establishments/est-1/eventos/competencias/c1/calendario/b%2F1',
    );
    expect(transport.requests[0].method).toBe('patch');
  });
});

describe('eventos API: sesión de pago DaviPay', () => {
  const checkout = makeCheckout();
  const payment = {
    paymentId: mockPaymentId,
    reference: mockReference,
    status: sampleData.status,
    amountMinor: sampleData.amountMinor,
    currency: sampleData.currency,
    checkout,
  };

  it('acepta el contrato real: sessionId + checkoutScriptUrl + testMode', async () => {
    transport.setHandler(() => ({ status: 201, data: payment }));

    const result = await startRegistrationCardPayment(sampleData.reg1);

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
        normalizeCardPaymentResult({ ...payment, checkout: makeCheckout2() } as never),
      ),
    ).toMatchObject({ status: 502, problem: { code: 'EVENT_CHECKOUT_SESSION_INVALID' } });
  });

  it('rechaza un script que no es http(s)', () => {
    expect(
      failureOf(() =>
        normalizeCardPaymentResult({
          ...payment,
          checkout: { ...checkout, checkoutScriptUrl: mockCheckoutScriptUrl },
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
    transport.setHandler(() => (makeRegistrationAlreadyPaidError()));

    await expect(startRegistrationCardPayment(sampleData.r1Id)).rejects.toMatchObject({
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
      if (url === '/auth/logout') return makeHttp204Response();
      if (url === '/eventos/competencias/c1/inscripciones' && method === 'post') {
        markSent();
        return reply;
      }
      throw new Error(`Solicitud inesperada: ${url}`);
    });

    await login(mockEmail, mockPassword);
    try {
      const registration = registerIndividual(sampleData.c1Id);
      const result = expect(registration).rejects.toMatchObject({ code: 'SESSION_CHANGED' });
      await sent;
      userId = 'second';
      await login(mockEmail2, mockPassword);
      sendReply(makeConfirmedSendReply());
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
