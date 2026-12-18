/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installTransport, type TransportReply } from '../../api/testTransport';

/**
 * Cobro del período pendiente sobre el cliente HTTP real.
 *
 * Aquí no se sustituyen `startPendingPayment` ni `startSubscription`: viaja el
 * `installTransport` de Axios, así que la petición es de verdad (método, ruta y
 * cuerpo) y el error que ve la pantalla es el que produce `src/api/client`. Solo
 * se sustituye lo que no es red: el contexto de sede del panel y el SDK del
 * proveedor. Las respuestas diferidas permiten observar el control en vuelo: un
 * POST en curso no se repite y su respuesta no se adopta si cambió la sede.
 */

const owner = vi.hoisted(() => ({ useOwnerPlan: vi.fn() }));
const davipay = vi.hoisted(() => ({ openDavipayCheckout: vi.fn() }));
const perms = vi.hoisted(() => ({ update: true }));

vi.mock('../../dashboard/useOwnerPlan', () => owner);
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'establishment:update' ? perms.update : true,
  }),
}));
vi.mock('../../lib/davipayCheckout', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/davipayCheckout')>();
  return { ...actual, openDavipayCheckout: davipay.openDavipayCheckout };
});

import { SubscriptionCheckoutDialog } from '../../components/plans/SubscriptionCheckoutDialog';
import { PlansPage } from './PlansPage';

const PAYMENT_SESSION = (establishmentId: string) =>
  `/establishments/${establishmentId}/subscription/payment-session`;

/** Respuesta cruda de la API, como la normaliza `src/api/subscriptions`. */
function subscriptionPayload(establishmentId: string) {
  return {
    establishmentId,
    status: 'pending_payment',
    planId: 'basic',
    planName: 'Básico',
    effectivePlanId: 'free',
    effectivePlanName: 'Gratuito',
    effectiveLimits: { spaces: 1, monthlyBookings: 50 },
    periodicity: 'monthly',
    priceMinor: '49900',
    currency: 'COP',
    currentPeriod: {
      startsAt: '2026-12-01T12:00:00.000Z',
      endsAt: '2027-01-01T12:00:00.000Z',
    },
    nextChargeAt: '2027-01-01T12:00:00.000Z',
    autoRenew: false,
    cancelAtPeriodEnd: false,
    pendingChange: null,
    periods: [],
    latestCharge: null,
  };
}

const catalogPayload = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    {
      id: 'free',
      name: 'Gratuito',
      tier: 0,
      prices: null,
      limits: { spaces: 1, monthlyBookings: 50 },
      benefits: [],
    },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
      limits: { spaces: 3, monthlyBookings: 500 },
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    },
  ],
};

const checkoutPayload = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-pendiente',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

let transport: ReturnType<typeof installTransport>;

function paymentSessionPosts(): number {
  return transport.requests.filter(
    (request) =>
      (request.method ?? 'get').toLowerCase() === 'post' &&
      (request.url ?? '').endsWith('/subscription/payment-session'),
  ).length;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <PlansPage />
      </QueryClientProvider>
    </MemoryRouter>
  );
  const view = render(tree());
  return { rerender: () => view.rerender(tree()), unmount: view.unmount };
}

describe('PlansPage · cobro del período pendiente por HTTP real', () => {
  beforeEach(() => {
    perms.update = true;
    owner.useOwnerPlan.mockReset();
    owner.useOwnerPlan.mockReturnValue({
      establishmentId: 'est-1',
      plan: { id: 'basic', name: 'Básico' },
      capabilities: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    davipay.openDavipayCheckout.mockReset();
    davipay.openDavipayCheckout.mockResolvedValue(undefined);

    // Ruta base: catálogo, suscripción pendiente y una sesión de pago lista
    // para cada sede. Cada prueba decide qué hacer con el POST.
    transport = installTransport((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') {
        return { status: 200, data: catalogPayload };
      }
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (url === '/establishments/est-2/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-2') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) {
        return { status: 201, data: checkoutPayload };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-2')) {
        return {
          status: 201,
          data: { ...checkoutPayload, reference: 'ref-sede-2', chargeId: 'chg-2' },
        };
      }
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });
  });

  afterEach(() => {
    transport.restore();
    cleanup();
  });

  function renderCheckout() {
    const client = new QueryClient();
    const onVerify = vi.fn();
    const openCheckout = vi.fn().mockResolvedValue(true);
    const dialog = (reads: number) => (
      <QueryClientProvider client={client}>
        <SubscriptionCheckoutDialog
          establishmentId="est-1"
          plan={catalogPayload.plans[1]}
          lastReadCount={reads}
          onClose={vi.fn()}
          onVerify={onVerify}
          openCheckout={openCheckout}
        />
      </QueryClientProvider>
    );
    const view = render(dialog(1));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    return { onVerify, openCheckout, verified: () => view.rerender(dialog(2)) };
  }

  it('un alta 502 y una recuperación sin respuesta exigen verificar antes del siguiente POST', async () => {
    const path = '/establishments/est-1/subscription';
    transport.setHandler((request) => {
      if (request.url === path) return { status: 502, data: { code: 'BAD_GATEWAY' } };
      if (paymentSessionPosts() === 1) return { error: 'timeout' };
      return { status: 201, data: checkoutPayload };
    });
    const { onVerify, openCheckout, verified } = renderCheckout();
    const retake = () => screen.getByRole('button', { name: 'Retomar pago pendiente' });
    await screen.findByText(/No recibimos la respuesta del alta/);
    fireEvent.click(retake());
    await screen.findByText(/No recibimos la respuesta del pago pendiente/);
    expect(onVerify).toHaveBeenCalledTimes(2);
    expect((retake() as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(retake());
    expect(paymentSessionPosts()).toBe(1);
    verified();
    fireEvent.click(retake());
    await screen.findByText('ref-pendiente');
    expect(transport.requests.map((r) => [r.method, r.url])).toEqual([
      ['post', path],
      ['post', PAYMENT_SESSION('est-1')],
      ['post', PAYMENT_SESSION('est-1')],
    ]);
    expect(openCheckout).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y abrir el pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
  });

  it('un 409 en el alta muestra el rechazo sin intentar recuperar otro pago', async () => {
    transport.setHandler(() => ({
      status: 409,
      data: { status: 409, code: 'ALREADY_ACTIVE', message: 'Ya hay un plan activo.' },
    }));
    const { onVerify, openCheckout } = renderCheckout();
    await screen.findByText('Ya hay un plan activo.');
    expect(transport.requests).toHaveLength(1);
    expect(transport.requests[0].url).toBe('/establishments/est-1/subscription');
    expect(onVerify).not.toHaveBeenCalled();
    expect(openCheckout).not.toHaveBeenCalled();
  });

  it('una caída de red deja el pago en duda, cuenta un solo POST y se retoma tras leer el estado', async () => {
    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) {
        return { error: 'network' };
      }
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    expect(await screen.findByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();
    // El mensaje del cliente HTTP no se imprime como texto técnico.
    expect(screen.queryByText(/No pudimos conectar con el servidor/)).toBeNull();
    expect(paymentSessionPosts()).toBe(1);
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    const pay = screen.getByRole('button', {
      name: 'Pagar período pendiente',
    }) as HTMLButtonElement;
    fireEvent.click(pay);
    expect(paymentSessionPosts()).toBe(1);

    // Verificar el estado lee la API de verdad y solo entonces se desbloquea.
    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    await waitFor(() =>
      expect(screen.queryByText(/No recibimos la respuesta del proveedor/)).toBeNull(),
    );
    expect(paymentSessionPosts()).toBe(1);

    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) {
        return { status: 201, data: checkoutPayload };
      }
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });
    fireEvent.click(
      (await screen.findByRole('button', { name: 'Pagar período pendiente' })) as HTMLButtonElement,
    );

    expect(await screen.findByText('ref-pendiente')).toBeTruthy();
    expect(paymentSessionPosts()).toBe(2);
  });

  it('un 5xx del proveedor tampoco se repite a ciegas y conserva la duda', async () => {
    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) {
        return {
          status: 502,
          data: { status: 502, code: 'BAD_GATEWAY', message: 'Bad Gateway' },
        };
      }
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    expect(await screen.findByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();
    expect(screen.queryByText(/Bad Gateway/)).toBeNull();
    expect(paymentSessionPosts()).toBe(1);
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Pagar período pendiente' }) as HTMLButtonElement)
          .disabled,
      ).toBe(true),
    );

    // Una verificación que vuelve a fallar no devuelve el cobro a la vista.
    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return {
          status: 500,
          data: { status: 500, code: 'INTERNAL', message: 'Internal Server Error' },
        };
      }
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Pagar período pendiente' })).toBeNull(),
    );
    expect(screen.getByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();
    expect(paymentSessionPosts()).toBe(1);
  });

  it('un 409 es una negativa del contrato: muestra su mensaje y no reconcilia', async () => {
    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) {
        return {
          status: 409,
          data: {
            status: 409,
            code: 'NOTHING_TO_PAY',
            message: 'No hay un período pendiente de pago.',
          },
        };
      }
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    expect(await screen.findByText(/No hay un período pendiente de pago/)).toBeTruthy();
    expect(screen.queryByText(/No recibimos la respuesta del proveedor/)).toBeNull();
    expect(paymentSessionPosts()).toBe(1);
    // Sin período pendiente no se abre nada ni se pinta una tarjeta de pago.
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(screen.queryByText(/período sin confirmar/)).toBeNull();
  });

  it('con el POST en vuelo no se envía otro y la sesión llega a la tarjeta', async () => {
    let release: ((reply: TransportReply) => void) | undefined;
    const gate = new Promise<TransportReply>((resolve) => {
      release = resolve;
    });
    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) return gate;
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });

    renderPage();
    const pay = (await screen.findByRole('button', {
      name: 'Pagar período pendiente',
    })) as HTMLButtonElement;

    fireEvent.click(pay);
    await waitFor(() => expect(paymentSessionPosts()).toBe(1));
    const inFlight = (await screen.findByRole('button', {
      name: 'Consultando el pago…',
    })) as HTMLButtonElement;
    expect(inFlight.disabled).toBe(true);
    fireEvent.click(inFlight);
    expect(paymentSessionPosts()).toBe(1);

    release?.({ status: 201, data: checkoutPayload });

    // La sesión llega y solo se pinta: para abrirla hace falta confirmación.
    expect(await screen.findByText('ref-pendiente')).toBeTruthy();
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(paymentSessionPosts()).toBe(1);
  });

  it('la respuesta en vuelo no se adopta si la sede cambió antes de llegar', async () => {
    let release: ((reply: TransportReply) => void) | undefined;
    const gate = new Promise<TransportReply>((resolve) => {
      release = resolve;
    });
    transport.setHandler((request) => {
      const url = request.url ?? '';
      const method = (request.method ?? 'get').toLowerCase();
      if (url === '/subscriptions/plans') return { status: 200, data: catalogPayload };
      if (url.startsWith('/subscriptions/plans/')) {
        const planId = url.slice('/subscriptions/plans/'.length);
        const plan = catalogPayload.plans.find((item) => item.id === planId);
        return plan
          ? { status: 200, data: plan }
          : { status: 404, data: { code: 'PLAN_NOT_FOUND' } };
      }
      if (url === '/establishments/est-1/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-1') };
      }
      if (url === '/establishments/est-2/subscription' && method === 'get') {
        return { status: 200, data: subscriptionPayload('est-2') };
      }
      if (method === 'post' && url === PAYMENT_SESSION('est-1')) return gate;
      throw new Error(`Solicitud inesperada: ${request.method} ${url}`);
    });

    const { rerender } = renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    await waitFor(() => expect(paymentSessionPosts()).toBe(1));

    // El dueño cambia de sede mientras la API todavía no responde.
    owner.useOwnerPlan.mockReturnValue({
      establishmentId: 'est-2',
      plan: { id: 'basic', name: 'Básico' },
      capabilities: [],
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });
    rerender();

    release?.({ status: 201, data: checkoutPayload });

    // La sesión era de est-1: no se pinta en est-2 ni se entrega al SDK.
    await waitFor(() => expect(screen.queryByText('ref-pendiente')).toBeNull());
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(paymentSessionPosts()).toBe(1);
  });
});
