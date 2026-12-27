/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { PlanCatalog, VenueSubscription } from '../../api/subscriptions';

const api = vi.hoisted(() => ({
  fetchPlanCatalog: vi.fn(),
  fetchPlanDetail: vi.fn(),
  fetchVenueSubscription: vi.fn(),
  quotePlanUpgrade: vi.fn(),
  confirmPlanUpgrade: vi.fn(),
  schedulePlanDowngrade: vi.fn(),
  setRenewalConsent: vi.fn(),
  startPendingPayment: vi.fn(),
  startSubscription: vi.fn(),
}));

const davipay = vi.hoisted(() => ({ openDavipayCheckout: vi.fn() }));
const owner = vi.hoisted(() => ({ useOwnerPlan: vi.fn() }));
const sessionClock = vi.hoisted(() => ({ version: 0 }));
const perms = vi.hoisted(() => ({ update: true }));

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, currentSessionVersion: () => sessionClock.version };
});
vi.mock('../../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/subscriptions')>();
  return { ...actual, ...api };
});
vi.mock('../../lib/davipayCheckout', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/davipayCheckout')>();
  return { ...actual, openDavipayCheckout: davipay.openDavipayCheckout };
});
vi.mock('../../dashboard/useOwnerPlan', () => owner);
vi.mock('../../auth/usePermissions', () => ({
  usePermissions: () => ({
    requirePermission: (code: string) =>
      code === 'establishment:update' ? perms.update : true,
  }),
}));

import { subscriptionKeys } from '../../api/subscriptions';
import { PlansPage } from './PlansPage';

const catalog: PlanCatalog = {
  currency: 'COP',
  periodicities: ['monthly', 'quarterly', 'yearly'],
  plans: [
    { id: 'free', name: 'Gratuito', tier: 0, prices: null, limits: { spaces: 1, monthlyBookings: 50 }, benefits: [] },
    {
      id: 'basic',
      name: 'Básico',
      tier: 1,
      prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
      limits: { spaces: 3, monthlyBookings: 500 },
      benefits: [{ capability: 'eventos.gestionar', label: 'Competencias' }],
    },
    {
      id: 'premium',
      name: 'Premium',
      tier: 2,
      prices: { monthly: '99900', quarterly: '269730', yearly: '959040' },
      limits: { spaces: 10, monthlyBookings: 5000 },
      benefits: [{ capability: 'convocatorias.lanzar', label: 'Convocatorias' }],
    },
  ],
};

const subscription: VenueSubscription = {
  establishmentId: 'est-1',
  status: 'active',
  planId: 'basic',
  planName: 'Básico',
  effectivePlanId: 'basic',
  effectivePlanName: 'Básico',
  effectiveLimits: { spaces: 3, monthlyBookings: 500 },
  periodicity: 'monthly',
  priceMinor: '49900',
  currency: 'COP',
  currentPeriod: {
    startsAt: '2026-12-01T12:00:00.000Z',
    endsAt: '2027-01-01T12:00:00.000Z',
  },
  nextChargeAt: '2027-01-01T12:00:00.000Z',
  autoRenew: true,
  cancelAtPeriodEnd: false,
  autoChargeConsent: { granted: true, grantedAt: '2026-12-01T12:00:00.000Z', revokedAt: null },
  pendingChange: null,
  consents: {
    storedReference: { granted: true, grantedAt: '2026-12-01T12:00:00.000Z', revokedAt: null },
    maskedCardData: { granted: false, grantedAt: null, revokedAt: '2026-12-05T12:00:00.000Z' },
  },
  periods: [
    {
      id: 'p1',
      startsAt: '2026-12-01T12:00:00.000Z',
      endsAt: '2027-01-01T12:00:00.000Z',
      dueAt: '2026-12-01T12:00:00.000Z',
      amountMinor: '49900',
      currency: 'COP',
      status: 'paid',
      paidAt: '2026-12-01T12:00:05.000Z',
    },
  ],
  latestCharge: {
    id: 'c1',
    reference: 'ref-1',
    status: 'approved',
    amountMinor: '49900',
    currency: 'COP',
    providerStatus: 'Aceptada',
    createdAt: '2026-12-01T12:00:00.000Z',
    confirmedAt: '2026-12-01T12:00:05.000Z',
  },
};

const checkoutSession = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '62500',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

const quote = {
  id: 'quote-1',
  fromPlanId: 'basic',
  toPlanId: 'premium',
  amountMinor: '62500',
  currency: 'COP',
  remainingDays: 21,
  periodStart: '2026-12-01T12:00:00.000Z',
  periodEnd: '2027-01-01T12:00:00.000Z',
  expiresAt: '2026-12-20T13:00:00.000Z',
};

/** Suscripción con un período por pagar: el plan efectivo sigue siendo Free. */
const pendingSubscription: VenueSubscription = {
  ...subscription,
  status: 'pending_payment',
  effectivePlanId: 'free',
  effectivePlanName: 'Gratuito',
  effectiveLimits: { spaces: 1, monthlyBookings: 50 },
};

function renderPage(path='/panel/planes') {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const tree = () => (
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <PlansPage />
      </QueryClientProvider>
    </MemoryRouter>
  );
  const view = render(tree());
  return {
    client,
    rerender: () => view.rerender(tree()),
    unmount: view.unmount,
  };
}

/** Sede visible del panel: cambiarla exige re-renderizar la misma página. */
function ownerPlanFor(establishmentId: string) {
  return {
    establishmentId,
    plan: { id: 'basic', name: 'Básico' },
    capabilities: [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  };
}

const timeoutError = () =>
  new ApiError(0, {
    status: 0,
    code: 'TIMEOUT',
    message: 'timeout del proveedor',
  });

describe('PlansPage', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    Object.values(davipay).forEach((mock) => mock.mockReset());
    owner.useOwnerPlan.mockReset();
    owner.useOwnerPlan.mockReturnValue(ownerPlanFor('est-1'));
    perms.update = true;
    sessionClock.version = 0;
    api.fetchPlanCatalog.mockResolvedValue(catalog);
    api.fetchPlanDetail.mockImplementation(async (planId: string) => {
      const plan = catalog.plans.find((item) => item.id === planId);
      if (!plan) throw new ApiError(404, { status: 404, code: 'PLAN_NOT_FOUND', message: 'El plan no existe.' });
      return plan;
    });
    api.fetchVenueSubscription.mockResolvedValue(subscription);
    davipay.openDavipayCheckout.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it('muestra plan efectivo, importe, período, último cargo y consentimientos', async () => {
    renderPage();

    expect(screen.getByRole('heading', { name: 'Plan actual' })).toBeTruthy();
    expect((await screen.findAllByText('Básico')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('$ 49.900 / mes')).length).toBeGreaterThan(0);
    expect(
      (await screen.findAllByText('1 de diciembre de 2026 – 1 de enero de 2027')).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText(/Aprobado/)).toBeTruthy();
    expect(screen.getByText(/Datos de tarjeta:/)).toBeTruthy();
    expect(screen.getByText('revocado')).toBeTruthy();
    expect(api.fetchPlanDetail).toHaveBeenCalledWith('basic');
    expect((await screen.findAllByText('Competencias')).length).toBeGreaterThan(0);
    expect(screen.getByText('3 canchas · 500 reservas al mes')).toBeTruthy();
  });

  it('no muestra el estado de pausa ni reactivación: la API no los expone', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'Plan actual' });

    expect(screen.queryByRole('button', { name: /Pausar suscripción/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Reactivar suscripción/ })).toBeNull();
  });

  it('cotiza el ascenso y solo cobra tras la confirmación explícita', async () => {
    api.quotePlanUpgrade.mockResolvedValue(quote);
    api.confirmPlanUpgrade.mockResolvedValue(checkoutSession);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ascender de plan' }));

    await waitFor(() =>
      expect(api.quotePlanUpgrade).toHaveBeenCalledWith('est-1', 'premium'),
    );
    expect(await screen.findByText(/Importe prorrateado por el resto del ciclo/)).toBeTruthy();
    expect(api.confirmPlanUpgrade).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y pagar' }));

    await waitFor(() => expect(api.confirmPlanUpgrade).toHaveBeenCalledWith('est-1', 'quote-1'));
    await waitFor(() => expect(davipay.openDavipayCheckout).toHaveBeenCalledTimes(1));
    expect(davipay.openDavipayCheckout.mock.calls[0][0]).toEqual(checkoutSession);
    // La apertura lleva la identidad de la sesión que inició el cobro: se
    // invoca, no se compara como función opaca.
    const options = davipay.openDavipayCheckout.mock.calls[0][2] as {
      identity?: () => unknown;
    };
    expect(typeof options.identity).toBe('function');
    expect(options.identity?.()).toBe(true);
    // Un logout o cambio de cuenta la invalida de inmediato.
    sessionClock.version += 1;
    expect(options.identity?.()).toBe(false);
    expect(
      await screen.findByText(/el plan nuevo se aplica cuando el proveedor confirma el pago/i),
    ).toBeTruthy();
    // Cerrar el checkout no es cobrar: la pantalla no anuncia que DaviPay recibió
    // nada, solo deja el ascenso en verificación.
    expect(screen.queryByText(/DaviPay recibió/i)).toBeNull();
    expect(await screen.findByText(/Cerraste el checkout de DaviPay/i)).toBeTruthy();
  });

  it('no anuncia el checkout si el proveedor no llegó a abrirlo', async () => {
    api.quotePlanUpgrade.mockResolvedValue(quote);
    api.confirmPlanUpgrade.mockResolvedValue(checkoutSession);
    // El SDK no abrió (la sesión cambió al cargar el script).
    davipay.openDavipayCheckout.mockResolvedValue(false);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ascender de plan' }));
    await screen.findByText(/Importe prorrateado por el resto del ciclo/);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y pagar' }));

    await waitFor(() => expect(davipay.openDavipayCheckout).toHaveBeenCalledTimes(1));
    await screen.findByRole('button', { name: 'Confirmar y pagar' });
    // No hubo checkout que cerrar: no se anuncia nada y la cotización sigue ahí.
    expect(screen.queryByText(/Cerraste el checkout de DaviPay/i)).toBeNull();
    expect(screen.queryByText(/La API registró el alta/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar y pagar' })).toBeTruthy();
  });

  it('no abre el checkout si la sesión cambió mientras se confirmaba la cotización', async () => {
    api.quotePlanUpgrade.mockResolvedValue(quote);
    let settleConfirm!: (value: typeof checkoutSession) => void;
    api.confirmPlanUpgrade.mockReturnValue(
      new Promise((resolve) => {
        settleConfirm = resolve;
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ascender de plan' }));
    await screen.findByText(/Importe prorrateado por el resto del ciclo/);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y pagar' }));
    await waitFor(() => expect(api.confirmPlanUpgrade).toHaveBeenCalled());

    // La persona cerró sesión en la pestaña con la confirmación en vuelo.
    sessionClock.version += 1;
    settleConfirm(checkoutSession);

    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Confirmar y pagar' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(screen.queryByText(/Cerraste el checkout de DaviPay/i)).toBeNull();
    expect(screen.queryByText(/La API registró el alta/i)).toBeNull();
  });

  it('programa el descenso al final del ciclo pagado', async () => {
    api.schedulePlanDowngrade.mockResolvedValue({
      ...subscription,
      pendingChange: { planId: 'free', effectiveAt: '2027-01-01T12:00:00.000Z' },
      cancelAtPeriodEnd: true,
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Programar descenso' }));

    await waitFor(() => expect(api.schedulePlanDowngrade).toHaveBeenCalledWith('est-1', 'free'));
    expect(await screen.findByText(/Descenso programado para el/)).toBeTruthy();
  });

  it('invalida las capacidades de la sede cuando el descenso deja Free efectivo de inmediato', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...subscription,
      periods: [{
        ...subscription.periods[0],
        startsAt: subscription.currentPeriod!.endsAt,
        endsAt: '2027-02-01T12:00:00.000Z',
        dueAt: subscription.currentPeriod!.endsAt,
        status: 'pending',
        paidAt: null,
      }],
    });
    api.schedulePlanDowngrade.mockResolvedValue({
      ...subscription,
      status: 'expired',
      planId: 'free',
      planName: 'Gratuito',
      effectivePlanId: 'free',
      effectivePlanName: 'Gratuito',
      effectiveLimits: { spaces: 1, monthlyBookings: 50 },
      currentPeriod: null,
      pendingChange: null,
      cancelAtPeriodEnd: true,
    });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const { client } = renderPage();
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    fireEvent.click(await screen.findByText('Renovación y permisos'));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Cancelar renovación y pasar a Free' }),
    );

    await waitFor(() => expect(api.schedulePlanDowngrade).toHaveBeenCalledWith('est-1', 'free'));
    // El menú se dibuja con las capacidades del plan efectivo: al quedar Free
    // hay que releerlas y no conservar las del plan anterior.
    await waitFor(() =>
      expect(invalidate).toHaveBeenCalledWith({
        queryKey: subscriptionKeys.capabilities('est-1'),
      }),
    );
    expect(await screen.findByText(/Renovación cancelada\. La sede ya está en Free/)).toBeTruthy();
  });

  it('no invalida las capacidades si el descenso queda programado sin cambiar el plan efectivo', async () => {
    api.schedulePlanDowngrade.mockResolvedValue({
      ...subscription,
      pendingChange: { planId: 'free', effectiveAt: '2027-01-01T12:00:00.000Z' },
      cancelAtPeriodEnd: true,
    });
    const { client } = renderPage();
    const invalidate = vi.spyOn(client, 'invalidateQueries');

    fireEvent.click(await screen.findByRole('button', { name: 'Programar descenso' }));

    await waitFor(() => expect(api.schedulePlanDowngrade).toHaveBeenCalledWith('est-1', 'free'));
    expect(await screen.findByText(/Descenso programado para el/)).toBeTruthy();
    expect(invalidate).not.toHaveBeenCalledWith({
      queryKey: subscriptionKeys.capabilities('est-1'),
    });
  });

  it('un enlace de otro período no abre la deuda actual',async()=>{
    api.fetchVenueSubscription.mockResolvedValue({...pendingSubscription,
      periods:[{...subscription.periods[0],status:'pending',paidAt:null}]});
    renderPage('/panel/planes?periodId=anterior');
    expect(await screen.findByText(/Este enlace no corresponde/)).toBeTruthy();
    expect(screen.queryByRole('button',{name:'Pagar período pendiente'})).toBeNull();
    expect(api.startPendingPayment).not.toHaveBeenCalled();
  });

  it('impide otro pago mientras el proveedor verifica la transacción', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...pendingSubscription, latestCharge: {
        ...subscription.latestCharge!, status:'pending', awaitingVerification:true,
      },
    });
    renderPage();
    expect(await screen.findByText(/Estamos verificando tu pago/)).toBeTruthy();
    expect(screen.queryByRole('button', { name:'Pagar período pendiente' })).toBeNull();
  });

  it('muestra la referencia y el importe reales y solo abre el pago al confirmar', async () => {
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledWith('est-1'));
    // Pedir la sesión no cobra: no se entrega nada al SDK sin confirmación.
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(await screen.findByText('ref-1')).toBeTruthy();
    expect(screen.getByText('$ 62.500')).toBeTruthy();
    // La API no publica el período: se dice «sin confirmar» y no se hereda el
    // período de «Mi plan».
    expect(screen.getByText(/período sin confirmar/)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir checkout del período pendiente' }));

    await waitFor(() => expect(davipay.openDavipayCheckout).toHaveBeenCalledTimes(1));
    expect(davipay.openDavipayCheckout.mock.calls[0][0]).toEqual(checkoutSession);
    // La identidad se invoca: vale con la sesión que abrió el pago y deja de
    // valer en cuanto la cuenta cambia.
    const options = davipay.openDavipayCheckout.mock.calls[0][2] as {
      identity?: () => unknown;
    };
    expect(typeof options.identity).toBe('function');
    expect(options.identity?.()).toBe(true);
    sessionClock.version += 1;
    expect(options.identity?.()).toBe(false);
    expect(await screen.findByText(/se aplica cuando el proveedor confirma/)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
    expect(screen.queryByText(/DaviPay recibió/i)).toBeNull();
    expect(await screen.findByText(/Cerraste el checkout de DaviPay/i)).toBeTruthy();
  });

  it('no abre el pago ni deja la referencia a la vista si la cuenta cambió', async () => {
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    const open = await screen.findByRole('button', {
      name: 'Abrir checkout del período pendiente',
    });

    // Otra cuenta inicia sesión antes del clic: esa sesión de pago ya no vale.
    sessionClock.version += 1;
    fireEvent.click(open);

    await waitFor(() => expect(screen.queryByText('ref-1')).toBeNull());
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(screen.queryByText(/Cerraste el checkout de DaviPay/i)).toBeNull();
  });

  it('no anuncia el pago si el checkout no llegó a abrirse', async () => {
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    davipay.openDavipayCheckout.mockResolvedValue(false);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Abrir checkout del período pendiente' }),
    );

    await waitFor(() => expect(davipay.openDavipayCheckout).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Cerraste el checkout de DaviPay/i)).toBeNull();
    // La tarjeta se retira: no queda un pago a medio abrir a un clic de distancia.
    await waitFor(() => expect(screen.queryByText('ref-1')).toBeNull());
  });

  it('un pago sin respuesta no se repite y se retoma tras verificar el estado', async () => {
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    api.startPendingPayment.mockRejectedValue(
      new ApiError(0, {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'timeout del proveedor',
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    expect(await screen.findByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();
    // El texto técnico no se imprime y el cobro queda bloqueado.
    expect(screen.queryByText(/timeout del proveedor/)).toBeNull();
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('button', { name: 'Pagar período pendiente' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    // Verificar el estado no envía nada: solo entonces se puede retomar.
    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    await waitFor(() =>
      expect(screen.queryByText(/No recibimos la respuesta del proveedor/)).toBeNull(),
    );
    expect(api.startPendingPayment).toHaveBeenCalledTimes(1);
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('button', { name: 'Pagar período pendiente' }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it('muestra el 409 del contrato sin reconciliar ni abrir el checkout', async () => {
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    api.startPendingPayment.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'NOTHING_TO_PAY',
        message: 'No hay un período pendiente de pago.',
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    expect(await screen.findByText(/No hay un período pendiente de pago/)).toBeTruthy();
    expect(screen.queryByText(/No recibimos la respuesta del proveedor/)).toBeNull();
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('retira el pago pendiente si el estado ya no lo admite', async () => {
    api.fetchVenueSubscription.mockResolvedValueOnce(pendingSubscription).mockResolvedValue(subscription);
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    expect(await screen.findByText('ref-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    // La suscripción volvió a estar activa: la tarjeta no deja una referencia
    // vieja a un clic de distancia.
    await waitFor(() => expect(screen.queryByText('ref-1')).toBeNull());
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('un alta sin respuesta refresca el estado y no repite la contratación', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...subscription,
      status: 'none',
      planId: 'free',
      effectivePlanId: 'free',
      effectivePlanName: 'Gratuito',
    });
    api.startSubscription.mockRejectedValue(
      new ApiError(502, { status: 502, code: 'BAD_GATEWAY', message: 'Bad Gateway' }),
    );
    renderPage();

    const card = await screen.findByRole('article', { name: 'Básico' });
    fireEvent.click(within(card).getByRole('button', { name: 'Contratar este plan' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar al pago' }));

    expect(await within(dialog).findByText(/No recibimos la respuesta del alta/)).toBeTruthy();
    // El estado se vuelve a consultar y el alta no se reenvía.
    await waitFor(() =>
      expect(api.fetchVenueSubscription.mock.calls.length).toBeGreaterThan(1),
    );
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('avisa que la sede mantiene límites Free mientras el pago no se confirme', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...subscription,
      status: 'pending_payment',
      effectivePlanId: 'free',
      effectivePlanName: 'Gratuito',
    });
    renderPage();

    expect(await screen.findByText(/pendiente de confirmación del proveedor/)).toBeTruthy();
  });

  it('no inventa precios si la API responde con un error técnico', async () => {
    api.fetchPlanCatalog.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
    );
    renderPage();

    expect(await screen.findByText(/respondió con un error al leer los planes/)).toBeTruthy();
    expect(screen.queryByText('Internal Server Error')).toBeNull();
  });

  it('sigue mostrando el plan efectivo cuando falta el detalle de la suscripción', async () => {
    api.fetchVenueSubscription.mockRejectedValue(
      new ApiError(404, { status: 404, code: 'NOT_FOUND', message: 'sin suscripción' }),
    );
    renderPage();

    expect(await screen.findByText(/todavía no publica el detalle de la suscripción/)).toBeTruthy();
    expect(screen.getAllByText('Básico').length).toBeGreaterThan(0);
  });

  it('no ofrece alta ni checkout mientras no conoce el estado de la suscripción', async () => {
    api.fetchVenueSubscription.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
    );
    renderPage();

    expect((await screen.findAllByText(/Verificando tu suscripción/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Contratar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Ascender de plan/ })).toBeNull();
  });

  it('abre el checkout de un plan de pago desde el comparador', async () => {
    api.fetchVenueSubscription.mockResolvedValue({ ...subscription, status: 'none', planId: 'free', effectivePlanId: 'free', effectivePlanName: 'Gratuito' });
    api.startSubscription.mockResolvedValue(checkoutSession);
    renderPage();

    const card = await screen.findByRole('article', { name: 'Básico' });
    fireEvent.click(within(card).getByRole('button', { name: 'Contratar este plan' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Básico' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Continuar al pago' })).toBeTruthy();
  });

  it('no permite reportar otra transferencia con una sesión preparada para abrir', async () => {
    api.fetchVenueSubscription.mockResolvedValue({...pendingSubscription, periods:[{
      ...subscription.periods[0],status:'pending',paidAt:null,
    }]});
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    renderPage();
    await screen.findByText('Reportar transferencia o pago por llave');
    fireEvent.click(screen.getByRole('button',{name:'Pagar período pendiente'}));
    await screen.findByRole('button',{name:'Abrir checkout del período pendiente'});
    expect(screen.queryByText('Reportar transferencia o pago por llave')).toBeNull();
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('muestra el total del período y bloquea pagar nuevamente mientras se verifica la transferencia', async () => {
    api.fetchVenueSubscription.mockResolvedValue({...subscription, periods:[{
      ...subscription.periods[0],startsAt:subscription.currentPeriod!.endsAt, endsAt:'2027-02-01T12:00:00Z',
      status:'pending', paidAt:null, amountMinor:'049900',transferStatus:'pending',
    }]});
    renderPage();
    expect(await screen.findByText('Pago en verificación')).toBeTruthy();
    expect(screen.getByText('$ 49.900 COP')).toBeTruthy();
    expect(screen.queryByRole('button',{name:'Pagar período pendiente'})).toBeNull();
    expect(screen.getByText(/Transferencia reportada/)).toBeTruthy();
  });

  it('permite revocar el consentimiento sin crear una sesión', async () => {
    const revoked = {...subscription, autoChargeConsent: {granted:false, grantedAt:null, revokedAt:'2027-01-01T12:00:00Z'}};
    api.setRenewalConsent.mockImplementation(async () => {
      api.fetchVenueSubscription.mockResolvedValue(revoked);
      return revoked;
    });
    renderPage();
    fireEvent.click(await screen.findByText('Renovación y permisos'));
    fireEvent.click(await screen.findByRole('button', { name: 'Dejar de preparar pagos de renovación' }));
    expect(await screen.findByRole('button', {name:'Preparar pagos de renovación'})).toBeTruthy();
    await waitFor(() => expect(api.setRenewalConsent).toHaveBeenCalledWith(subscription.establishmentId, false));
    expect(api.startPendingPayment).not.toHaveBeenCalled();
  });

  it('permite pagar la renovación durante la vigencia del plan sin abrir el checkout automáticamente', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...subscription,
      timezone: 'Europe/Madrid',
      graceEndsAt: '2027-01-08T02:00:00.000Z',
      periods: [{
        ...subscription.periods[0], status: 'pending', paidAt: null,
        startsAt: subscription.currentPeriod!.endsAt, dueAt: subscription.currentPeriod!.endsAt,
        endsAt: '2027-02-01T12:00:00.000Z',
      }],
    });
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    expect(screen.getByText(/período de gracia/).textContent).toContain('Europe/Madrid');
    // La fecha visible se lee en la zona de la sede: 8 de enero a las 3:00 en
    // Madrid, no el 7 de enero a las 9 de la noche de Bogotá.
    const grace = screen.getByText(/período de gracia/);
    expect(grace.textContent).toContain('8 de enero de 2027');
    expect(grace.textContent).toContain('3:00');
    expect(grace.textContent).not.toContain('7 de enero');
    expect(grace.querySelector('time')?.dateTime).toBe('2027-01-08T02:00:00.000Z');
    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/transferencia bancaria por PSE/)).toBeTruthy();
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('deja de ofrecer pagar el período pendiente si falla la verificación del estado', async () => {
    api.fetchVenueSubscription
      .mockResolvedValueOnce({
        ...subscription,
        status: 'pending_payment',
        effectivePlanId: 'free',
        effectivePlanName: 'Gratuito',
        periods: [
          {
            id: 'p1',
            startsAt: '2027-01-01T12:00:00.000Z',
            endsAt: '2027-02-01T12:00:00.000Z',
            dueAt: '2027-01-01T12:00:00.000Z',
            amountMinor: '49900',
            currency: 'COP',
            status: 'pending',
            paidAt: null,
          },
        ],
      })
      .mockRejectedValue(
        new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
      );
    renderPage();

    expect(await screen.findByRole('button', { name: 'Pagar período pendiente' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Pagar período pendiente' })).toBeNull(),
    );
    expect(api.startPendingPayment).not.toHaveBeenCalled();
    expect((await screen.findAllByText(/no ofrecemos pagos/)).length).toBeGreaterThan(0);
  });

  it('no permite confirmar una cotización abierta si falla la verificación', async () => {
    api.fetchVenueSubscription
      .mockResolvedValueOnce(subscription)
      .mockRejectedValue(
        new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
      );
    api.quotePlanUpgrade.mockResolvedValue(quote);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ascender de plan' }));
    expect(await screen.findByText(/Importe prorrateado por el resto del ciclo/)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Verificar estado' })[0]);

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Confirmar y pagar' })).toBeNull(),
    );
    expect(
      (await screen.findAllByText(/no enviamos el cobro de esta cotización/)).length,
    ).toBeGreaterThan(0);
    expect(api.confirmPlanUpgrade).not.toHaveBeenCalled();
  });

  it('permite reintentar la consulta de la suscripción desde el error', async () => {
    api.fetchVenueSubscription
      .mockRejectedValueOnce(
        new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
      )
      .mockResolvedValue(subscription);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar suscripción' }));

    await waitFor(() => expect(api.fetchVenueSubscription).toHaveBeenCalledTimes(2));
    expect(
      (await screen.findAllByText('1 de diciembre de 2026 – 1 de enero de 2027')).length,
    ).toBeGreaterThan(0);
  });

  it('bloquea el pago durante la verificación y lo libera con la lectura buena', async () => {
    api.startPendingPayment.mockRejectedValue(timeoutError());
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    let release!: (value: VenueSubscription) => void;
    const inFlight = new Promise<VenueSubscription>((resolve) => {
      release = resolve;
    });

    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));

    expect(await screen.findByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();
    // La reconciliación automática no retira la duda: el cobro sigue bloqueado.
    await waitFor(() => expect(api.fetchVenueSubscription).toHaveBeenCalledTimes(2));
    const pay = screen.getByRole('button', {
      name: 'Pagar período pendiente',
    }) as HTMLButtonElement;
    await waitFor(() => expect(pay.disabled).toBe(true));
    // Insistir no reenvía el POST.
    fireEvent.click(pay);
    expect(api.startPendingPayment).toHaveBeenCalledTimes(1);

    // La lectura que pide la persona se queda en vuelo: sigue bloqueado.
    api.fetchVenueSubscription.mockReturnValue(inFlight);
    const verify = screen.getByRole('button', {
      name: 'Verificar estado',
    }) as HTMLButtonElement;
    fireEvent.click(verify);
    await waitFor(() => expect(verify.disabled).toBe(true));
    expect(pay.disabled).toBe(true);

    release(pendingSubscription);

    await waitFor(() => expect(pay.disabled).toBe(false));
    expect(screen.queryByText(/No recibimos la respuesta del proveedor/)).toBeNull();
    expect(api.startPendingPayment).toHaveBeenCalledTimes(1);
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('si la verificación falla el pago sigue bloqueado y no se repite el POST', async () => {
    api.fetchVenueSubscription
      .mockResolvedValueOnce(pendingSubscription)
      .mockRejectedValue(
        new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
      );
    api.startPendingPayment.mockRejectedValue(timeoutError());
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    expect(await screen.findByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    // Sin lectura nueva el estado queda sin verificar: no se ofrece el cobro.
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Pagar período pendiente' })).toBeNull(),
    );
    expect(screen.getByText(/No recibimos la respuesta del proveedor/)).toBeTruthy();
    expect(api.startPendingPayment).toHaveBeenCalledTimes(1);
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('deja la tarjeta del pago deshabilitada si la verificación falla', async () => {
    api.fetchVenueSubscription.mockResolvedValue(pendingSubscription);
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    const open = (await screen.findByRole('button', {
      name: 'Abrir checkout del período pendiente',
    })) as HTMLButtonElement;
    expect(open.disabled).toBe(false);

    // La verificación posterior falla: la caché aún dice «pago pendiente», pero
    // sin estado verificado la sesión no se entrega al SDK.
    api.fetchVenueSubscription.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado' }));

    await waitFor(() =>
      expect(
        (screen.getByRole('button', {
          name: 'Abrir checkout del período pendiente',
        }) as HTMLButtonElement).disabled,
      ).toBe(true),
    );
    expect(screen.getByText(/no está verificado/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Abrir checkout del período pendiente' }),
    );
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('descarta la respuesta del pago si la sede cambió mientras viajaba', async () => {
    api.fetchVenueSubscription.mockImplementation((id: string) =>
      Promise.resolve({ ...pendingSubscription, establishmentId: id }),
    );
    let settle!: (value: typeof checkoutSession) => void;
    api.startPendingPayment.mockReturnValue(
      new Promise((resolve) => {
        settle = resolve;
      }),
    );
    const { rerender } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledWith('est-1'));

    // El dueño cambia de sede antes de que llegue la sesión de pago.
    owner.useOwnerPlan.mockReturnValue(ownerPlanFor('est-2'));
    rerender();

    settle(checkoutSession);

    await waitFor(() => expect(screen.queryByText('ref-1')).toBeNull());
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('no deja a la vista el pago pendiente de otra sede al cambiar de sede', async () => {
    api.fetchVenueSubscription.mockImplementation((id: string) =>
      Promise.resolve({ ...pendingSubscription, establishmentId: id }),
    );
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    const { rerender } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    expect(await screen.findByText('ref-1')).toBeTruthy();

    owner.useOwnerPlan.mockReturnValue(ownerPlanFor('est-2'));
    rerender();

    await waitFor(() => expect(screen.queryByText('ref-1')).toBeNull());
    owner.useOwnerPlan.mockReturnValue(ownerPlanFor('est-1'));
    rerender();
    await screen.findByRole('button', { name: 'Pagar período pendiente' });
    expect(screen.queryByText('ref-1')).toBeNull();
    expect(davipay.openDavipayCheckout).not.toHaveBeenCalled();
  });

  it('la identidad del SDK incluye la sede: dejar de valer si cambia mientras carga', async () => {
    api.fetchVenueSubscription.mockImplementation((id: string) =>
      Promise.resolve({ ...pendingSubscription, establishmentId: id }),
    );
    api.startPendingPayment.mockResolvedValue(checkoutSession);
    let settleOpen!: () => void;
    davipay.openDavipayCheckout.mockReturnValue(
      new Promise<void>((resolve) => {
        settleOpen = resolve;
      }),
    );
    const { rerender } = renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Pagar período pendiente' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Abrir checkout del período pendiente' }),
    );
    await waitFor(() => expect(davipay.openDavipayCheckout).toHaveBeenCalledTimes(1));

    const options = davipay.openDavipayCheckout.mock.calls[0][2] as {
      identity?: () => unknown;
    };
    expect(options.identity?.()).toBe(true);

    // La sede cambió con el script del proveedor cargando: no puede abrirse.
    owner.useOwnerPlan.mockReturnValue(ownerPlanFor('est-2'));
    rerender();
    expect(options.identity?.()).toBe(false);

    settleOpen();
    await waitFor(() => expect(screen.queryByText('ref-1')).toBeNull());
  });

  it('no ofrece contratar mientras la transferencia de otro período sigue en verificación', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...pendingSubscription,
      planId: 'free',
      planName: 'Gratuito',
      periods: [{
        ...subscription.periods[0],
        status: 'pending',
        paidAt: null,
        transferStatus: 'pending',
      }],
    });
    renderPage();

    expect(await screen.findByText('Pago en verificación')).toBeTruthy();
    expect(await screen.findByText(/no contratamos ni cambiamos tu plan/)).toBeTruthy();
    const contract = screen.getAllByRole('button', { name: 'Contratar este plan' }) as HTMLButtonElement[];
    expect(contract.length).toBeGreaterThan(0);
    expect(contract.every((button) => button.disabled)).toBe(true);
    fireEvent.click(contract[0]);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('no cotiza ni programa cambios de plan mientras hay un pago en verificación', async () => {
    api.fetchVenueSubscription.mockResolvedValue({
      ...subscription,
      periods: [{
        ...subscription.periods[0],
        startsAt: subscription.currentPeriod!.endsAt,
        endsAt: '2027-02-01T12:00:00.000Z',
        dueAt: subscription.currentPeriod!.endsAt,
        status: 'pending',
        paidAt: null,
        transferStatus: 'pending',
      }],
    });
    api.quotePlanUpgrade.mockResolvedValue(quote);
    renderPage();

    expect(await screen.findByText('Pago en verificación')).toBeTruthy();
    const upgrade = screen.getByRole('button', { name: 'Ascender de plan' }) as HTMLButtonElement;
    expect(upgrade.disabled).toBe(true);
    fireEvent.click(upgrade);
    expect(api.quotePlanUpgrade).not.toHaveBeenCalled();

    const downgrade = screen.getByRole('button', { name: 'Programar descenso' }) as HTMLButtonElement;
    expect(downgrade.disabled).toBe(true);
    fireEvent.click(downgrade);
    expect(api.schedulePlanDowngrade).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('Renovación y permisos'));
    const toFree = screen.getByRole('button', {
      name: 'Cancelar renovación y pasar a Free',
    }) as HTMLButtonElement;
    expect(toFree.disabled).toBe(true);
    fireEvent.click(toFree);
    expect(api.schedulePlanDowngrade).not.toHaveBeenCalled();
  });

  it('no permite confirmar una cotización abierta mientras hay un pago en verificación', async () => {
    api.fetchVenueSubscription
      .mockResolvedValueOnce(subscription)
      .mockResolvedValue({
        ...subscription,
        latestCharge: { ...subscription.latestCharge!, awaitingVerification: true },
      });
    api.quotePlanUpgrade.mockResolvedValue(quote);
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Ascender de plan' }));
    expect(await screen.findByRole('button', { name: 'Confirmar y pagar' })).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Verificar estado' })[0]);

    expect(await screen.findByText(/no enviamos el cobro de esta cotización/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Confirmar y pagar' })).toBeNull();
    expect(api.confirmPlanUpgrade).not.toHaveBeenCalled();
  });

  it('no ofrece contratar ni pagar el plan sin establishment:update', async () => {
    perms.update = false;
    api.fetchVenueSubscription.mockResolvedValue({
      ...subscription,
      status: 'none',
      planId: 'free',
      effectivePlanId: 'free',
      effectivePlanName: 'Gratuito',
    });
    renderPage();

    expect(
      await screen.findByText(/Contratar, ascender o pagar es del dueño/),
    ).toBeTruthy();
    expect(
      (await screen.findAllByText('Contratar o cambiar el plan es del dueño de la sede.'))
        .length,
    ).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Contratar este plan' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Ascender de plan' })).toBeNull();
  });
});
