#!/usr/bin/env node
/**
 * Smoke E2E del pago de reserva sobre la aplicación web COMPILADA.
 *
 * Sirve `dist/` desde un servidor HTTP efímero, abre Chromium headless con
 * Playwright (dependencia de desarrollo ya declarada) y sustituye SOLO el
 * transporte HTTP por fixtures con forma de contrato. No hay backend, ni red de
 * pagos, ni SMTP, ni datos reales: el script de DaviPay es un fixture local que
 * simula el cierre del checkout.
 *
 * Uso:
 *   npm run build
 *   node scripts/smoke/bookingPayment.smoke.mjs
 *
 * Variables:
 *   SMOKE_OUT_DIR  carpeta de evidencias (por defecto `<repo>/smoke-artifacts`).
 *
 * Salida: una línea PASS/FAIL por comprobación, JSON con el resumen y captura
 * de pantalla ante el primer fallo de cada escenario. Código 0 solo si todo pasa.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const distDir = path.join(repoRoot, 'dist');
const outDir = process.env.SMOKE_OUT_DIR
  ? path.resolve(process.env.SMOKE_OUT_DIR)
  : path.join(repoRoot, 'smoke-artifacts');
const startedAt = Date.now();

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

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

async function startStaticServer() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname === '/davipay-checkout.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
      res.end(DAVIPAY_SCRIPT);
      return;
    }
    const requested = path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, '');
    const file = path.join(distDir, requested === '/' ? 'index.html' : requested);
    try {
      const body = await readFile(file);
      res.writeHead(200, {
        'content-type': MIME[path.extname(file)] ?? 'application/octet-stream',
      });
      res.end(body);
    } catch {
      // SPA: cualquier ruta desconocida vuelve a index.html.
      const body = await readFile(path.join(distDir, 'index.html'));
      res.writeHead(200, { 'content-type': MIME['.html'] });
      res.end(body);
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return { server, baseUrl: `http://127.0.0.1:${port}` };
}

async function waitForUrl(page, pattern, timeout = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (pattern.test(new URL(page.url()).pathname + new URL(page.url()).search)) return;
    await page.waitForTimeout(100);
  }
  throw new Error(`URL inesperada: ${page.url()} (se esperaba ${pattern})`);
}

async function count(locator) {
  return locator.count();
}

const results = [];
let currentScenario = 'arranque';

async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    results.push({ scenario: currentScenario, name, ok: true, ms: Date.now() - started });
    console.log(`PASS  ${currentScenario} :: ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    results.push({
      scenario: currentScenario,
      name,
      ok: false,
      ms: Date.now() - started,
      error: error instanceof Error ? error.message : String(error),
    });
    console.log(`FAIL  ${currentScenario} :: ${name} -> ${error instanceof Error ? error.message : error}`);
    throw error;
  }
}

async function newHarness(browser, baseUrl, options = {}) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
  });
  const page = await context.newPage();
  const state = makeState(options);
  const consoleErrors = [];
  page.on('console', (message) => {
    // Los 401/404 son respuestas de fixture esperadas (sin sesión, id ajeno);
    // Chromium las registra como "Failed to load resource" y no son fallos.
    if (
      message.type() === 'error' &&
      !/Failed to load resource.*status of (401|404)/.test(message.text()) &&
      // Navegar mientras el retorno consulta la reserva cancela el fetch en vuelo.
      !/net::ERR_(NETWORK_CHANGED|ABORTED)/.test(message.text())
    ) {
      consoleErrors.push(message.text());
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  await page.route('**/api/v1/**', async (route) => {
    const reply = fixtureApi(state, baseUrl)(route.request());
    await route.fulfill({
      status: reply.status,
      contentType: 'application/json',
      body: reply.status === 204 ? '' : JSON.stringify(reply.body),
    });
  });
  return { context, page, state, consoleErrors };
}

async function main() {
  try {
    await readFile(path.join(distDir, 'index.html'));
  } catch {
    throw new Error('No existe dist/index.html. Ejecuta `npm run build` antes del smoke.');
  }
  await mkdir(outDir, { recursive: true });

  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  let failure = null;

  const run = async (scenario, fn) => {
    currentScenario = scenario;
    const harness = await newHarness(browser, baseUrl);
    try {
      await fn(harness);
      if (harness.consoleErrors.length > 0) {
        throw new Error(`Errores de consola/navegación: ${harness.consoleErrors.join(' | ')}`);
      }
    } catch (error) {
      failure = error;
      const shot = path.join(outDir, `fail-${scenario.replace(/[^a-z0-9]+/gi, '-')}.png`);
      await harness.page.screenshot({ path: shot, fullPage: true }).catch(() => {});
      console.log(`  captura: ${shot}`);
      throw error;
    } finally {
      await harness.context.close();
    }
  };

  const login = async (page) => {
    await page.locator('input[type="email"]').fill(PLAYER.email);
    await page.locator('input[type="password"]').fill('Clave-Smoke-123');
    await page.getByRole('button', { name: 'Iniciar sesión' }).click();
  };

  try {
    await run('enlace-email-sin-sesion', async ({ page, state }) => {
      state.session = false;
      await step('el enlace del correo exige sesión del jugador sin filtrar datos', async () => {
        await page.goto(
          `${baseUrl}/pagar/reserva/${IDS.pendingCard}?status=paid&total=0&publicCode=MANIPULADO`,
          { waitUntil: 'load' },
        );
        await page.getByRole('heading', { name: 'Pago de reserva' }).waitFor({ timeout: 15_000 });
        assert.match(await page.locator('body').innerText(), /inicia sesión|iniciar sesión/i);
        assert.equal(await count(page.getByText(/MANIPULADO/)), 0);
        assert.equal(await count(page.getByText(/PROPIA-123/)), 0);
      });

      await step('el CTA de login conserva el destino y vuelve a /pagar/reserva/:id', async () => {
        const cta = page.getByRole('link', { name: 'Iniciar sesión' });
        await cta.waitFor({ timeout: 10_000 });
        await cta.click();
        await waitForUrl(page, /^\/login$/);
        assert.equal(
          await page.evaluate(() => window.history.state?.usr?.from ?? null),
          `/pagar/reserva/${IDS.pendingCard}`,
          'el login debe recibir `from` con el destino del correo',
        );
        await login(page);
        await page.waitForURL(`**/pagar/reserva/${IDS.pendingCard}`, { timeout: 15_000 });
        await page.getByRole('heading', { name: 'Pago de tu reserva' }).waitFor({ timeout: 15_000 });
        assert.match(await page.locator('body').innerText(), /45\.000/);
        assert.equal(await count(page.getByText(/MANIPULADO/)), 0);
      });
    });

    await run('ficha-sede', async ({ page, state }) => {
      state.bookings = [
        booking(IDS.pendingCard),
        booking(IDS.pendingOtherVenue, { establishmentId: 'est-2' }),
        booking(IDS.pendingCash, { paymentMethod: 'cash' }),
        booking(IDS.paidCard, { status: 'confirmed', publicCode: 'PROPIA-PAGADA' }),
        booking(IDS.foreign, {
          playerId: 'player-2',
          createdByUserId: 'player-2',
          publicCode: 'AJENA-999',
          totalMinor: '9999999',
        }),
      ];

      await step('la ficha enlaza solo la reserva propia pendiente de tarjeta de esa sede', async () => {
        await page.goto(`${baseUrl}/sedes/sede-norte`, { waitUntil: 'load' });
        await page.getByRole('heading', { name: 'Sede Norte' }).waitFor({ timeout: 15_000 });
        const links = page.getByRole('link', { name: 'Pagar mi reserva' });
        await links.first().waitFor({ timeout: 10_000 });
        assert.equal(await count(links), 1);
        assert.equal(
          await links.first().getAttribute('href'),
          `/pagar/reserva/${IDS.pendingCard}`,
        );
        const body = await page.locator('body').innerText();
        assert.doesNotMatch(body, /PROPIA-123|45\.000|AJENA-999/);
        const ownList = state.calls.filter((call) => call.pathname === '/me/bookings');
        assert.ok(ownList.length >= 1);
        assert.equal(ownList[0].search.status, 'pending_payment');
        assert.equal(ownList[0].search.limit, '50');
        assert.equal(JSON.stringify(ownList[0].search).includes(PLAYER.id), false);
      });

      await step('desde la ficha se llega a /pagar/reserva/:id con datos de la API', async () => {
        await page.getByRole('link', { name: 'Pagar mi reserva' }).click();
        await page.getByRole('heading', { name: 'Pago de tu reserva' }).waitFor({ timeout: 15_000 });
        assert.equal(new URL(page.url()).pathname, `/pagar/reserva/${IDS.pendingCard}`);
        await page.getByRole('button', { name: 'Continuar al pago' }).waitFor({ timeout: 10_000 });
      });
    });

    await run('ficha-sin-enlace', async ({ page, state }) => {
      state.bookings = [booking(IDS.pendingCash, { paymentMethod: 'cash' })];
      await step('sin reserva propia de tarjeta no hay enlace de pago en la ficha', async () => {
        await page.goto(`${baseUrl}/sedes/sede-norte`, { waitUntil: 'load' });
        await page.getByRole('heading', { name: 'Sede Norte' }).waitFor({ timeout: 15_000 });
        await page.waitForTimeout(500);
        assert.equal(await count(page.getByRole('link', { name: 'Pagar mi reserva' })), 0);
      });
    });

    await run('reserva-ajena', async ({ page }) => {
      await step('un id ajeno responde «no encontramos» sin revelar código ni importe', async () => {
        await page.goto(
          `${baseUrl}/pagar/reserva/${IDS.foreign}?publicCode=MANIPULADO&total=1`,
          { waitUntil: 'load' },
        );
        await page.getByText(/No encontramos esa reserva/).waitFor({ timeout: 15_000 });
        const body = await page.locator('body').innerText();
        assert.doesNotMatch(body, /AJENA-999|MANIPULADO|99\.999\.900/);
      });
    });

    await run('retorno-pasarela', async ({ page, state }) => {
      await step('pagado: «Pago confirmado» desde la API, no desde la URL', async () => {
        state.bookings = [
          booking(IDS.paidCard, { status: 'confirmed', publicCode: 'PROPIA-PAGADA' }),
        ];
        await page.goto(
          `${baseUrl}/reservas/${IDS.paidCard}?status=pending&payment=failed`,
          { waitUntil: 'load' },
        );
        await page.getByRole('heading', { name: 'Pago confirmado' }).waitFor({ timeout: 15_000 });
        assert.equal(await count(page.getByRole('heading', { name: 'Estamos confirmando tu pago' })), 0);
        const manage = page.getByRole('link', { name: 'Gestionar pago' });
        assert.equal(await manage.getAttribute('href'), `/pagar/reserva/${IDS.paidCard}`);
      });

      await step('pendiente: «Estamos confirmando» ignora ?status=paid y ofrece reintento', async () => {
        state.bookings = [booking(IDS.pendingCard)];
        await page.goto(
          `${baseUrl}/reservas/${IDS.pendingCard}?status=paid&payment=success`,
          { waitUntil: 'load' },
        );
        await page.getByRole('heading', { name: 'Estamos confirmando tu pago' }).waitFor({
          timeout: 15_000,
        });
        assert.equal(await count(page.getByRole('heading', { name: 'Pago confirmado' })), 0);
        const retry = page.getByRole('link', { name: 'Reintentar pago' });
        assert.equal(await retry.getAttribute('href'), `/pagar/reserva/${IDS.pendingCard}`);
        await retry.click();
        await page.getByRole('heading', { name: 'Pago de tu reserva' }).waitFor({ timeout: 15_000 });
      });

      await step('cancelada: la reserva ya no está activa, sin culpar al pago', async () => {
        state.bookings = [
          booking(IDS.failedCard, { status: 'expired', publicCode: 'PROPIA-FALLIDA' }),
        ];
        await page.goto(`${baseUrl}/reservas/${IDS.failedCard}?status=paid`, { waitUntil: 'load' });
        await page.getByRole('heading', { name: 'La reserva ya no está activa' }).waitFor({
          timeout: 15_000,
        });
        // Cerrar el checkout o dejar vencer la reserva no prueba un cobro
        // fallido: la copy remite a la sede y no declara el pago como fallido.
        const alert = await page.getByRole('alert').innerText();
        assert.match(alert, /cargo/);
        assert.doesNotMatch(alert, /no se completó|no se confirmó/);
        assert.equal(await count(page.getByRole('link', { name: 'Reintentar pago' })), 0);
        assert.equal(await count(page.getByRole('heading', { name: 'Pago confirmado' })), 0);
      });
    });

    await run('retorno-sin-sesion', async ({ page, state }) => {
      state.session = false;
      state.bookings = [booking(IDS.pendingCard)];
      await step('el retorno de la pasarela pide sesión y conserva /reservas/:id', async () => {
        await page.goto(`${baseUrl}/reservas/${IDS.pendingCard}?status=paid`, {
          waitUntil: 'load',
        });
        await page.getByRole('heading', { name: 'Estado de tu reserva' }).waitFor({
          timeout: 15_000,
        });
        const cta = page.getByRole('link', { name: 'Iniciar sesión' });
        await cta.waitFor({ timeout: 10_000 });
        await cta.click();
        await waitForUrl(page, /^\/login$/);
        await login(page);
        await page.waitForURL(`**/reservas/${IDS.pendingCard}`, { timeout: 15_000 });
        await page.getByRole('heading', { name: 'Estamos confirmando tu pago' }).waitFor({
          timeout: 15_000,
        });
        assert.equal(await count(page.getByRole('heading', { name: 'Pago confirmado' })), 0);
      });
    });

    await run('cerrar-pasarela', async ({ page, state }) => {
      await step('cerrar el checkout no comunica un pago confirmado', async () => {
        await page.goto(`${baseUrl}/pagar/reserva/${IDS.pendingCard}`, { waitUntil: 'load' });
        await page.getByRole('button', { name: 'Continuar al pago' }).click();
        await page.getByRole('button', { name: 'Abrir checkout DaviPay' }).waitFor({
          timeout: 15_000,
        });
        await page.getByRole('button', { name: 'Abrir checkout DaviPay' }).click();
        await page.getByText('Aún no vemos la confirmación del cobro').waitFor({
          timeout: 30_000,
        });
        assert.equal(await count(page.getByRole('heading', { name: 'Pago exitoso' })), 0);
        assert.equal(await count(page.getByText(/quedó confirmada/)), 0);
        assert.ok(
          state.calls.filter((call) => call.pathname === `/me/bookings/${IDS.pendingCard}`).length > 1,
          'la página debe releer la reserva antes de afirmar nada',
        );
        assert.equal(state.cardPaymentStarts, 1);

        await page.goto(`${baseUrl}/reservas/${IDS.pendingCard}`, { waitUntil: 'load' });
        await page.getByRole('heading', { name: 'Estamos confirmando tu pago' }).waitFor({
          timeout: 15_000,
        });
        assert.equal(await count(page.getByRole('heading', { name: 'Pago confirmado' })), 0);
      });
    });

    await run('pago-confirmado', async ({ page, state }) => {
      state.settleOnPoll = 'confirmed';
      await step('cuando la API confirma el cobro, la página muestra «Pago exitoso»', async () => {
        await page.goto(`${baseUrl}/pagar/reserva/${IDS.pendingCard}`, { waitUntil: 'load' });
        await page.getByRole('button', { name: 'Continuar al pago' }).click();
        await page.getByRole('button', { name: 'Abrir checkout DaviPay' }).waitFor({
          timeout: 15_000,
        });
        await page.getByRole('button', { name: 'Abrir checkout DaviPay' }).click();
        await page.getByRole('heading', { name: 'Pago exitoso' }).waitFor({ timeout: 20_000 });
        assert.match(await page.locator('body').innerText(), /PROPIA-123/);

        await page.goto(`${baseUrl}/reservas/${IDS.pendingCard}`, { waitUntil: 'load' });
        await page.getByRole('heading', { name: 'Pago confirmado' }).waitFor({ timeout: 15_000 });
      });
    });
  } catch (error) {
    failure = error;
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }

  const passed = results.filter((item) => item.ok).length;
  const failed = results.length - passed;
  const summary = {
    ok: failed === 0 && !failure,
    startedAt: new Date(startedAt).toISOString(),
    durationMs: Date.now() - startedAt,
    baseUrl,
    total: results.length,
    passed,
    failed,
    failure: failure instanceof Error ? failure.message : failure,
    results,
  };
  const summaryPath = path.join(outDir, 'booking-payment-smoke.json');
  await writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`);
  console.log(`\n${passed}/${results.length} comprobaciones OK en ${summary.durationMs} ms`);
  console.log(`resumen: ${summaryPath}`);
  if (!summary.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
