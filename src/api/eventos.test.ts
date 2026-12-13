/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './client';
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
import { installTransport } from './testTransport';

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

  it('sin deporte no manda `sportCode`', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchPlayerCompetitions('est-1');

    expect(transport.requests[0].params).toEqual({ establishmentId: 'est-1' });
  });

  it('consulta ficha, equipos y solicitudes de ingreso', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchPlayerCompetition('c 1');
    await fetchPlayerTeams('c 1');
    await fetchTeamJoinRequests('t-1');
    await fetchTeamJoinRequests('t-1', 'approved');

    expect(transport.requests.map((request) => request.url)).toEqual([
      '/eventos/competencias/c%201',
      '/eventos/competencias/c%201/equipos',
      '/eventos/equipos/t-1/solicitudes',
      '/eventos/equipos/t-1/solicitudes',
    ]);
    expect(transport.requests[2].params).toEqual({ status: 'pending' });
    expect(transport.requests[3].params).toEqual({ status: 'approved' });
  });

  it('crea equipo, se une, se inscribe y resuelve solicitudes', async () => {
    transport.setHandler(() => ({ status: 201, data: { id: 'x' } }));

    await createTeam('c-1', { name: 'Los Tigres', visibility: 'public' });
    await joinTeam('t 1');
    await registerIndividual('c 1');
    await resolveTeamJoinRequest('t-1', 'r 1', 'rejected');
    await startRegistrationCardPayment('r 1');
    await fetchMyRegistrations();

    const [team, join, individual, resolve, card, mine] = transport.requests;
    expect(team).toMatchObject({
      method: 'post',
      url: '/eventos/competencias/c-1/equipos',
    });
    expect(JSON.parse(team.data)).toEqual({
      name: 'Los Tigres',
      visibility: 'public',
    });
    expect(join).toMatchObject({ method: 'post', url: '/eventos/equipos/t%201/ingreso' });
    expect(individual).toMatchObject({
      method: 'post',
      url: '/eventos/competencias/c%201/inscripciones',
    });
    expect(JSON.parse(individual.data)).toEqual({});
    expect(resolve).toMatchObject({
      method: 'patch',
      url: '/eventos/equipos/t-1/solicitudes/r%201',
    });
    expect(JSON.parse(resolve.data)).toEqual({ status: 'rejected' });
    expect(card).toMatchObject({
      method: 'post',
      url: '/eventos/inscripciones/r%201/pago-davipay',
    });
    expect(mine).toMatchObject({ method: 'get', url: '/me/eventos/inscripciones' });
  });
});

describe('eventos API: rutas que faltaban del panel', () => {
  it('lista deportes y la ficha de la competencia', async () => {
    transport.setHandler(() => ({ status: 200, data: [] }));

    await fetchSports('est-1');
    await fetchCompetition('est-1', 'c 1');

    expect(transport.requests.map((request) => request.url)).toEqual([
      '/establishments/est-1/eventos/deportes',
      '/establishments/est-1/eventos/competencias/c%201',
    ]);
  });

  it('actualiza la competencia y consulta/crea partidos', async () => {
    transport.setHandler(() => ({ status: 200, data: {} }));

    await updateCompetition('est-1', 'c-1', { name: 'Copa 2' });
    await fetchMatches('est-1', 'c-1', { groupId: 'g-1', status: 'played' });
    await createMatch('est-1', 'c-1', {
      homeRegistrationId: 'r-1',
      awayRegistrationId: 'r-2',
    });

    const [patch, matches, create] = transport.requests;
    expect(patch).toMatchObject({
      method: 'patch',
      url: '/establishments/est-1/eventos/competencias/c-1',
    });
    expect(JSON.parse(patch.data)).toEqual({ name: 'Copa 2' });
    expect(matches.url).toBe('/establishments/est-1/eventos/competencias/c-1/partidos');
    expect(matches.params).toEqual({ groupId: 'g-1', status: 'played' });
    expect(create).toMatchObject({
      method: 'post',
      url: '/establishments/est-1/eventos/competencias/c-1/partidos',
    });
  });

  it('mueve un bloque del calendario', async () => {
    transport.setHandler(() => ({ status: 200, data: {} }));

    await updateScheduleBlock('est-1', 'c-1', 'b 1', { spaceId: 'space-2' });

    expect(transport.requests[0]).toMatchObject({
      method: 'patch',
      url: '/establishments/est-1/eventos/competencias/c-1/calendario/b%201',
    });
    expect(JSON.parse(transport.requests[0].data)).toEqual({ spaceId: 'space-2' });
  });

  it('ignora un 409 de otro código y un detalle incompleto', async () => {
    const otherCode = new ApiError(409, {
      status: 409,
      code: 'OTHER',
      message: 'otro',
    } as never);
    expect(scheduleConflict(otherCode)).toBeNull();

    const incomplete = new ApiError(409, {
      status: 409,
      code: 'SCHEDULE_CONFLICT',
      message: 'ocupado',
      details: { spaceId: 'space-1' },
    } as never);
    expect(scheduleConflict(incomplete)).toBeNull();
  });
});
