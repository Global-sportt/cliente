const PLAYER = {
  id: 'player-1',
  email: 'jugadora@example.test',
  status: 'active',
  emailVerified: true,
  displayName: 'Jugadora Uno',
  firstName: 'Jugadora',
  lastName: 'Uno',
  nationalId: null,
  residenceAddress: null,
  residenceCity: null,
  birthDate: null,
  sex: null,
  avatarUrl: null,
  locale: 'es-CO',
  createdAt: '2026-11-01T00:00:00.000Z',
};

const SESSION = {
  accessToken: 'smoke-access-token',
  tokenType: 'Bearer',
  expiresIn: 3600,
  accessTokenExpiresAt: '2026-12-13T23:59:59.000Z',
  user: PLAYER,
};

const IDS = {
  pendingCard: '11111111-1111-4111-8111-111111111111',
  pendingOtherVenue: '22222222-2222-4222-8222-222222222222',
  pendingCash: '33333333-3333-4333-8333-333333333333',
  paidCard: '44444444-4444-4444-8444-444444444444',
  failedCard: '55555555-5555-4555-8555-555555555555',
  foreign: '66666666-6666-4666-8666-666666666666',
};

function booking(id, overrides = {}) {
  return {
    id,
    publicCode: 'PROPIA-123',
    establishmentId: 'est-1',
    spaceId: 'space-1',
    playerId: PLAYER.id,
    createdByUserId: PLAYER.id,
    startsAt: '2026-12-20T15:00:00.000Z',
    endsAt: '2026-12-20T16:00:00.000Z',
    status: 'pending_payment',
    paymentMethod: 'card',
    totalMinor: '4500000',
    currency: 'COP',
    expiresAt: null,
    createdAt: '2026-12-13T12:00:00.000Z',
    updatedAt: '2026-12-13T12:00:00.000Z',
    ...overrides,
  };
}

const VENUE = {
  id: 'est-1',
  slug: 'sede-norte',
  name: 'Sede Norte',
  description: 'Canchas de fútbol en el norte de Bogotá.',
  city: 'Bogotá',
  address: 'Calle 100 # 15-20',
  contactPhone: '+57 300 123 4567',
  contactEmail: 'hola@sede.test',
  cancellationPolicy: null,
  usagePolicy: null,
  rules: null,
  timezone: 'America/Bogota',
  currency: 'COP',
  latitude: 4.65,
  longitude: -74.05,
  distanceKm: null,
  sports: ['futbol'],
  photos: [],
  logoUrl: null,
  primaryColor: null,
  secondaryColor: null,
  bannerUrl: null,
  spaces: [],
};

const ESTABLISHMENT = {
  id: 'est-1',
  name: 'Sede Norte',
  slug: 'sede-norte',
  timezone: 'America/Bogota',
  currency: 'COP',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const DAVIPAY_SCRIPT = `
/* Fixture local: simula que la persona cierra el checkout sin pagar. */
window.ePayco = {
  checkout: {
    configure: function () {
      return {
        setHooks: function (hooks) { window.__davipayHooks = hooks; },
        open: function () {
          window.__davipayOpened = true;
          setTimeout(function () {
            if (window.__davipayHooks && window.__davipayHooks.onClosed) {
              window.__davipayHooks.onClosed({ code: 'SMOKE_CLOSED' });
            }
          }, 30);
        }
      };
    }
  }
};
`;

/** Estado de fixtures independiente por escenario. */
function makeState(options = {}) {
  return {
    session: options.session ?? true,
    bookings: options.bookings ?? [booking(IDS.pendingCard)],
    /** Si se define, `/me/bookings/:id` devuelve este estado tras crear el pago. */
    settleOnPoll: options.settleOnPoll ?? null,
    cardPaymentStarts: 0,
    calls: [],
  };
}

function problem(status, code, message) {
  return { status, code, message };
}

function fixtureApi(state, baseUrl) {
  return (request) => {
    const url = new URL(request.url());
    const pathname = url.pathname.replace(/^\/api\/v1/, '');
    const method = request.method();
    const search = url.searchParams;
    state.calls.push({ method, pathname, search: Object.fromEntries(search) });

    const json = (status, body) => ({ status, body });

    if (pathname === '/auth/csrf') return json(200, { csrfToken: 'smoke-csrf' });
    if (pathname === '/auth/refresh') {
      return state.session
        ? json(200, SESSION)
        : json(401, problem(401, 'UNAUTHENTICATED', 'Sin sesión'));
    }
    if (pathname === '/auth/login') {
      state.session = true;
      return json(200, SESSION);
    }
    if (pathname === '/auth/logout') return json(204, null);

    if (pathname === '/me/bookings' && method === 'GET') {
      if (!state.session) return json(401, problem(401, 'UNAUTHENTICATED', 'Sin sesión'));
      const status = search.get('status');
      const items = state.bookings.filter(
        (row) => row.playerId === PLAYER.id && (!status || row.status === status),
      );
      return json(200, { items, nextCursor: null, hasMore: false });
    }

    const myBooking = pathname.match(/^\/me\/bookings\/([^/]+)$/);
    if (myBooking && method === 'GET') {
      if (!state.session) return json(401, problem(401, 'UNAUTHENTICATED', 'Sin sesión'));
      const id = decodeURIComponent(myBooking[1]);
      const row = state.bookings.find((item) => item.id === id);
      if (!row || row.playerId !== PLAYER.id) {
        return json(404, problem(404, 'NOT_FOUND', 'No encontrado'));
      }
      if (state.settleOnPoll && state.cardPaymentStarts > 0) {
        return json(200, { ...row, status: state.settleOnPoll });
      }
      return json(200, row);
    }

    const startCardPayment = pathname.match(/^\/me\/bookings\/([^/]+)\/card-payment$/);
    if (startCardPayment && method === 'POST') {
      if (!state.session) return json(401, problem(401, 'UNAUTHENTICATED', 'Sin sesión'));
      const id = decodeURIComponent(startCardPayment[1]);
      const row = state.bookings.find((item) => item.id === id);
      if (!row || row.playerId !== PLAYER.id) {
        return json(404, problem(404, 'NOT_FOUND', 'No encontrado'));
      }
      state.cardPaymentStarts += 1;
      return json(200, {
        paymentId: 'pay-smoke-1',
        reference: 'REF-SMOKE',
        status: 'pending',
        currency: 'COP',
        bookingAmountMinor: row.totalMinor,
        platformFeeMinor: '0',
        gatewayFeeEstimatedMinor: '125000',
        totalMinor: row.totalMinor,
        internationalCardsAllowed: false,
        checkout: {
          sessionId: 'sess-smoke-1',
          checkoutScriptUrl: `${baseUrl}/davipay-checkout.js`,
          testMode: true,
        },
      });
    }

    if (pathname === '/establishments/est-1') return json(200, ESTABLISHMENT);
    if (pathname === '/me/establishments' && method === 'GET') {
      // Jugador con membresía activa: el login no lo desvía al alta de sede.
      return json(200, [
        {
          id: 'est-1',
          name: 'Sede Norte',
          slug: 'sede-norte',
          status: 'active',
          groups: ['player'],
        },
      ]);
    }
    if (pathname === '/public/establishments/sede-norte') return json(200, VENUE);

    return json(404, problem(404, 'NOT_FOUND', `Sin fixture: ${method} ${pathname}`));
  };
}

export { PLAYER, IDS, DAVIPAY_SCRIPT, makeState, fixtureApi };

export const password = 'Clave-Smoke-123';

export const bookings = {
  makePendingCard: () => booking(IDS.pendingCard),
  makePendingOtherVenue: () => booking(IDS.pendingOtherVenue, { establishmentId: 'est-2' }),
  makePendingCash: () => booking(IDS.pendingCash, { paymentMethod: 'cash' }),
  makePaidCard: () => booking(IDS.paidCard, { status: 'confirmed', publicCode: 'PROPIA-PAGADA' }),
  makeForeign: () => booking(IDS.foreign, {
    playerId: 'player-2',
    createdByUserId: 'player-2',
    publicCode: 'AJENA-999',
    totalMinor: '9999999',
  }),
  makeFailedCard: () => booking(IDS.failedCard, { status: 'expired', publicCode: 'PROPIA-FALLIDA' }),
};
