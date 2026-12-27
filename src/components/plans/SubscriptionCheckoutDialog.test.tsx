/** @vitest-environment jsdom */
import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { PlanOffer, SubscriptionCheckout } from '../../api/subscriptions';

const api = vi.hoisted(() => ({
  startSubscription: vi.fn(),
  startPendingPayment: vi.fn(),
}));

const sessionClock = vi.hoisted(() => ({ version: 0 }));

vi.mock('../../api/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/client')>();
  return { ...actual, currentSessionVersion: () => sessionClock.version };
});

vi.mock('../../api/subscriptions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/subscriptions')>();
  return { ...actual, ...api };
});

import { SubscriptionCheckoutDialog } from './SubscriptionCheckoutDialog';

const plan: PlanOffer = {
  id: 'basic',
  name: 'Básico',
  tier: 1,
  prices: { monthly: '49900', quarterly: '134730', yearly: '479040' },
  limits: { spaces: 3, monthlyBookings: 500 },
  benefits: [],
};

const session: SubscriptionCheckout = {
  subscriptionId: 'sub-1',
  chargeId: 'chg-1',
  reference: 'ref-1',
  amountMinor: '49900',
  currency: 'COP',
  checkout: {
    sessionId: 'session-1',
    checkoutScriptUrl: 'https://gateway.test/checkout.js',
    testMode: true,
  },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function renderDialog(
  overrides: Partial<Parameters<typeof SubscriptionCheckoutDialog>[0]> = {},
  { strict = false }: { strict?: boolean } = {},
) {
  const onClose = vi.fn();
  const onVerifying = vi.fn();
  const onVerify = vi.fn();
  const openCheckout = vi.fn().mockResolvedValue(undefined);
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  });
  const tree = (props: Partial<Parameters<typeof SubscriptionCheckoutDialog>[0]>) => (
    <QueryClientProvider client={client}>
      <SubscriptionCheckoutDialog
        establishmentId="est-1"
        plan={plan}
        onClose={onClose}
        onVerifying={onVerifying}
        onVerify={onVerify}
        openCheckout={openCheckout}
        {...props}
      />
    </QueryClientProvider>
  );
  const renderTree = strict
    ? (props: Partial<Parameters<typeof SubscriptionCheckoutDialog>[0]>) => (
        <StrictMode>{tree(props)}</StrictMode>
      )
    : tree;
  const view = render(renderTree(overrides));
  return {
    onClose,
    onVerifying,
    onVerify,
    openCheckout,
    render: (props: Partial<Parameters<typeof SubscriptionCheckoutDialog>[0]>) =>
      view.rerender(renderTree(props)),
    unmount: view.unmount,
  };
}

describe('SubscriptionCheckoutDialog', () => {
  beforeEach(() => {
    Object.values(api).forEach((mock) => mock.mockReset());
    api.startSubscription.mockResolvedValue(session);
    api.startPendingPayment.mockResolvedValue(session);
    sessionClock.version = 0;
  });

  afterEach(cleanup);

  it('crea el período a reportar sin abrir el SDK al elegir transferencia', async () => {
    const onTransfer = vi.fn();
    const {openCheckout} = renderDialog({onTransfer});
    fireEvent.click(screen.getByText('Pagar por transferencia o llave'));
    await waitFor(() => expect(onTransfer).toHaveBeenCalledTimes(1));
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    expect(openCheckout).not.toHaveBeenCalled();
    expect(screen.queryByText('Continuar al pago')).toBeNull();
    expect(screen.queryByText('Pagar por transferencia o llave')).toBeNull();
  });

  it('bloquea ambos métodos si se pierde la respuesta al iniciar una transferencia', async () => {
    const onTransfer = vi.fn();
    api.startSubscription.mockRejectedValueOnce(
      new ApiError(0, {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'No pudimos conectar con el servidor.',
      }),
    );
    const {openCheckout, onVerify} = renderDialog({onTransfer});
    fireEvent.click(screen.getByText('Pagar por transferencia o llave'));
    await waitFor(() => expect(onVerify).toHaveBeenCalled());
    expect(onTransfer).not.toHaveBeenCalled();
    expect(openCheckout).not.toHaveBeenCalled();
    expect(screen.queryByText('Continuar al pago')).toBeNull();
    expect(screen.queryByText('Pagar por transferencia o llave')).toBeNull();
  });

  it('un 403 al iniciar una transferencia no anuncia el período ni navega', async () => {
    const onTransfer = vi.fn();
    api.startSubscription.mockRejectedValueOnce(
      new ApiError(403, {
        status: 403,
        code: 'PLAN_NOT_AVAILABLE',
        message: 'El plan no está disponible para esta sede.',
      }),
    );
    const { onVerify } = renderDialog({ onTransfer });

    fireEvent.click(screen.getByText('Pagar por transferencia o llave'));

    expect((await screen.findByRole('alert')).textContent).toContain(
      'El plan no está disponible para esta sede.',
    );
    expect(screen.queryByText(/Período creado/)).toBeNull();
    expect(onTransfer).not.toHaveBeenCalled();
    // Un 403 es un rechazo confirmado: no se reconcilia ni se bloquea el alta.
    expect(onVerify).not.toHaveBeenCalled();
    expect(screen.getByText('Pagar por transferencia o llave')).toBeTruthy();
  });

  it('un timeout al iniciar una transferencia exige reconciliación sin repetir el alta', async () => {
    const onTransfer = vi.fn();
    api.startSubscription.mockRejectedValue(
      new ApiError(0, {
        status: 0,
        code: 'TIMEOUT',
        message: 'La solicitud tardó demasiado.',
      }),
    );
    renderDialog({ onTransfer });

    fireEvent.click(screen.getByText('Pagar por transferencia o llave'));

    expect(await screen.findByText(/No recibimos la respuesta del alta/)).toBeTruthy();
    // No se repite el POST ni se navega a reportar una transferencia incierta.
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    expect(onTransfer).not.toHaveBeenCalled();
    expect(screen.queryByText(/La solicitud tardó demasiado/)).toBeNull();
    expect(screen.queryByText('Pagar por transferencia o llave')).toBeNull();
  });

  it('reconcilia la suscripción si el alta por transferencia llega con el diálogo cerrado', async () => {
    const pendingStart = deferred<SubscriptionCheckout>();
    api.startSubscription.mockReturnValue(pendingStart.promise);
    const onTransfer = vi.fn();
    const { onVerify, unmount } = renderDialog({ onTransfer });

    fireEvent.click(screen.getByText('Pagar por transferencia o llave'));
    await waitFor(() => expect(api.startSubscription).toHaveBeenCalledTimes(1));
    unmount();
    pendingStart.resolve(session);

    await waitFor(() => expect(onVerify).toHaveBeenCalledTimes(1));
    expect(onTransfer).not.toHaveBeenCalled();
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
  });

  it('no reconcilia ni navega si la sesión cambió antes del alta por transferencia', async () => {
    const pendingStart = deferred<SubscriptionCheckout>();
    api.startSubscription.mockReturnValue(pendingStart.promise);
    const onTransfer = vi.fn();
    const { onVerify } = renderDialog({ onTransfer });

    fireEvent.click(screen.getByText('Pagar por transferencia o llave'));
    await waitFor(() => expect(api.startSubscription).toHaveBeenCalledTimes(1));
    sessionClock.version += 1;
    pendingStart.resolve(session);
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });

    expect(onVerify).not.toHaveBeenCalled();
    expect(onTransfer).not.toHaveBeenCalled();
  });

  it('ofrece las periodicidades que publica la API con su precio', () => {
    renderDialog();

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Mensual');
    expect(dialog.textContent).toContain('Trimestral');
    expect(dialog.textContent).toContain('Anual');
    expect(dialog.textContent).toContain('$ 49.900 / mes');
  });

  it('contrata el plan con la periodicidad elegida y abre el checkout real', async () => {
    const { openCheckout, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('radio', { name: /Anual/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await waitFor(() =>
      expect(api.startSubscription).toHaveBeenCalledWith('est-1', {
        planId: 'basic',
        periodicity: 'yearly',
      }),
    );
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
    expect(openCheckout.mock.calls[0][0]).toEqual(session);
    expect(onVerifying).toHaveBeenCalled();
    // No se declara el cobro: el plan espera la confirmación del proveedor.
    expect(await screen.findByText(/el proveedor confirma el pago/i)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
  });

  it('muestra el error de la API y no abre el checkout si la contratación falla', async () => {
    api.startSubscription.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'SUBSCRIPTION_EXISTS',
        message: 'La sede ya tiene suscripción.',
      }),
    );
    const { openCheckout, onVerify, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/ya tiene suscripción/i)).toBeTruthy();
    expect(openCheckout).not.toHaveBeenCalled();
    expect(onVerifying).not.toHaveBeenCalled();
    // Un 409 es la negativa legítima del contrato: no se reconcilia ni se
    // ofrece retomar un pago que la persona no pidió.
    expect(onVerify).not.toHaveBeenCalled();
    expect(screen.queryByText(/No recibimos la respuesta del alta/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Continuar al pago' })).toBeTruthy();
  });

  it('no ofrece contratar un plan sin precio publicado', () => {
    renderDialog({ plan: { ...plan, prices: null } });

    expect(screen.getByRole('status').textContent).toContain('no publica precio');
    expect(screen.queryByRole('button', { name: 'Continuar al pago' })).toBeNull();
  });

  it('reabrir el pago usa la sesión de pago pendiente y no repite el alta', async () => {
    const { openCheckout } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledWith('est-1'));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    // El alta se envió una sola vez: reabrir no crea otra suscripción.
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    expect(await screen.findByText(/el proveedor confirma el pago/i)).toBeTruthy();
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
  });

  it('conserva la sesión del alta y reintenta la apertura sin repetir el alta', async () => {
    const openCheckout = vi
      .fn()
      .mockRejectedValueOnce(new Error('ventana bloqueada'))
      .mockResolvedValue(undefined);
    const { onVerifying } = renderDialog({ openCheckout });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByText(/No se pudo abrir el checkout/i)).toBeTruthy();
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    expect(onVerifying).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    expect(openCheckout.mock.calls[1][0]).toEqual(session);
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(onVerifying).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/pago confirmado/i)).toBeNull();
  });

  it('pide confirmación explícita si el pago reabierto cambió de importe o referencia', async () => {
    const changed: SubscriptionCheckout = {
      ...session,
      chargeId: 'chg-2',
      reference: 'ref-2',
      amountMinor: '19900',
    };
    api.startPendingPayment.mockResolvedValue(changed);
    const { openCheckout, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    expect(await screen.findByText(/El pago pendiente cambió/)).toBeTruthy();
    expect(screen.getByText('ref-2')).toBeTruthy();
    // La API no publica el período de la sesión: se dice «sin confirmar» y no
    // se heredan las fechas de la consulta de «Mi plan».
    expect(screen.getByText(/período sin confirmar/)).toBeTruthy();
    expect(screen.getByRole('dialog').textContent).not.toMatch(
      /\d{1,2} de (enero|febrero|diciembre) de \d{4}/,
    );
    // Nada nuevo se envía al SDK antes de la confirmación explícita.
    expect(openCheckout).toHaveBeenCalledTimes(1);
    expect(onVerifying).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y abrir el pago' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    expect(openCheckout.mock.calls[1][0]).toEqual(changed);
    expect(screen.queryByText(/El pago pendiente cambió/)).toBeNull();
  });

  it('pide confirmación explícita si no puede comparar el pago anterior', async () => {
    api.startPendingPayment.mockResolvedValue({ ...session, reference: '' });
    const { openCheckout } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    expect(await screen.findByText(/No pudimos comparar este pago/)).toBeTruthy();
    expect(openCheckout).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Confirmar y abrir el pago' })).toBeTruthy();
  });

  it('un alta sin respuesta no repite el alta y deja retomar el pago con su confirmación', async () => {
    api.startSubscription.mockRejectedValue(
      new ApiError(0, {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'timeout del proveedor',
      }),
    );
    api.startPendingPayment.mockResolvedValue({
      ...session,
      reference: 'ref-pendiente',
      amountMinor: '50000',
    });
    const { openCheckout, onVerify, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    expect(await screen.findByText(/No recibimos la respuesta del alta/)).toBeTruthy();
    // Se refresca el estado real: el alta pudo registrarse igual.
    expect(onVerify).toHaveBeenCalled();
    // No se reenvía el alta, no se abre nada y no se anuncia ningún cobro.
    expect(screen.queryByRole('button', { name: 'Continuar al pago' })).toBeNull();
    expect(screen.queryByText(/DaviPay recibió/)).toBeNull();
    // El texto técnico del fallo no se imprime.
    expect(screen.queryByText(/timeout del proveedor/)).toBeNull();
    expect(openCheckout).not.toHaveBeenCalled();
    expect(onVerifying).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Retomar pago pendiente' }));

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledWith('est-1'));
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
    // El pago retomado se enseña con la referencia, el importe y el período
    // reales de la sesión…
    expect(await screen.findByText('ref-pendiente')).toBeTruthy();
    expect(screen.getByText(/\$ 50\.000/)).toBeTruthy();
    expect(screen.getByText(/No pudimos comparar este pago/)).toBeTruthy();
    expect(screen.getByText(/período sin confirmar/)).toBeTruthy();
    // …y no se abre hasta que la persona lo confirme.
    expect(openCheckout).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y abrir el pago' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
    expect(openCheckout.mock.calls[0][0]).toMatchObject({ reference: 'ref-pendiente' });
    await waitFor(() => expect(onVerifying).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Volver a abrir el pago' })).toBeTruthy();
  });

  it('cerrar con el alta sin respuesta refresca el estado y no anuncia un pago', async () => {
    api.startSubscription.mockRejectedValue(
      new ApiError(502, { status: 502, code: 'BAD_GATEWAY', message: 'Bad Gateway' }),
    );
    const { onClose, onVerify, onVerifying } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText(/No recibimos la respuesta del alta/);
    expect(onVerify).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Verificar estado y cerrar' }));

    expect(onVerify).toHaveBeenCalledTimes(2);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onVerifying).not.toHaveBeenCalled();
  });

  it('no imprime el 5xx técnico al reconciliar y mantiene el pago bloqueado si el estado falla', async () => {
    api.startSubscription.mockRejectedValue(
      new ApiError(500, { status: 500, code: 'INTERNAL', message: 'Internal Server Error' }),
    );
    const { render: rerender, openCheckout } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await screen.findByText(/No recibimos la respuesta del alta/);
    expect(screen.queryByText(/Internal Server Error/)).toBeNull();

    // La verificación del estado falló: no se ofrece retomar el cobro.
    rerender({ paymentBlocked: true });
    const retake = screen.getByRole('button', {
      name: 'Retomar pago pendiente',
    }) as HTMLButtonElement;
    expect(retake.disabled).toBe(true);
    expect(screen.getByRole('status').textContent).toContain(
      'No pudimos verificar el estado de tu suscripción',
    );
    fireEvent.click(retake);
    expect(api.startPendingPayment).not.toHaveBeenCalled();
    expect(openCheckout).not.toHaveBeenCalled();
  });

  it('no bloquea el pago ni pinta fechas cuando la API no publica el período de la sesión', async () => {
    const { openCheckout } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('ref-1');
    expect(dialog.textContent).toContain('$ 49.900');
    expect(dialog.textContent).not.toMatch(/\d{1,2} de (enero|febrero|diciembre) de \d{4}/);
    // El alta sigue adelante: sin fechas no se inventa ni se impide pagar.
    expect(screen.queryByText(/no se puede contratar/i)).toBeNull();
  });

  it('bloquea la periodicidad mientras el alta está en curso y anunciar el importe de la sesión', async () => {
    const pendingStart = deferred<SubscriptionCheckout>();
    api.startSubscription.mockReturnValue(pendingStart.promise);
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    const fieldset = screen.getByRole('group', {
      name: /Periodicidad del cobro/,
    }) as HTMLFieldSetElement;
    await waitFor(() => expect(fieldset.disabled).toBe(true));
    fireEvent.click(screen.getByRole('radio', { name: /Anual/ }));

    pendingStart.resolve(session);

    // La confirmación muestra el importe de la sesión creada, no la selección.
    expect((await screen.findAllByText('$ 49.900')).length).toBeGreaterThan(0);
    expect(screen.queryByText('$ 479.040')).toBeNull();
  });

  it('no abre el checkout si el diálogo se cerró antes de la respuesta', async () => {
    const pendingStart = deferred<SubscriptionCheckout>();
    api.startSubscription.mockReturnValue(pendingStart.promise);
    const { openCheckout, onVerifying, unmount } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(api.startSubscription).toHaveBeenCalledTimes(1));

    unmount();
    pendingStart.resolve(session);
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });

    expect(openCheckout).not.toHaveBeenCalled();
    expect(onVerifying).not.toHaveBeenCalled();
  });

  it('abre y reabre el checkout dentro de StrictMode', async () => {
    const { openCheckout, onVerifying } = renderDialog({}, { strict: true });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onVerifying).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledWith('est-1'));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    expect(api.startSubscription).toHaveBeenCalledTimes(1);
  });

  it('pasa la identidad de la sesión del diálogo al abrir el checkout', async () => {
    const { openCheckout } = renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));
    const options = openCheckout.mock.calls[0][1] as { identity: () => unknown };
    expect(typeof options.identity).toBe('function');
    // Con la misma sesión la identidad sigue siendo la del diálogo…
    expect(options.identity()).toBe(true);
  });

  it('la identidad deja de valer si el diálogo se cierra antes de que el SDK abra', async () => {
    const pendingOpen = deferred<void>();
    const openCheckout = vi.fn().mockReturnValue(pendingOpen.promise);
    const { unmount } = renderDialog({ openCheckout });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));

    const options = openCheckout.mock.calls[0][1] as { identity: () => unknown };
    expect(options.identity()).toBe(true);

    // La persona cerró el diálogo mientras el SDK cargaba: el cobro ya no vale.
    unmount();
    expect(options.identity()).toBe(false);

    pendingOpen.resolve();
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });

  it('deshabilita Reintentar con el pago bloqueado o mientras la apertura está en curso', async () => {
    const pendingOpen = deferred<void>();
    const openCheckout = vi.fn().mockRejectedValueOnce(new Error('sdk'));
    const { render: rerender } = renderDialog({ openCheckout });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));

    const retry = (await screen.findByRole('button', {
      name: 'Reintentar',
    })) as HTMLButtonElement;
    expect(retry.disabled).toBe(false);

    // Con el estado de la suscripción sin verificar no se reintenta el cobro.
    rerender({ openCheckout, paymentBlocked: true });
    expect(
      (screen.getByRole('button', { name: 'Reintentar' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    // Con el pago permitido, el reintento abre el SDK una sola vez.
    openCheckout.mockReturnValue(pendingOpen.promise);
    rerender({ openCheckout });
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
    expect(
      (screen.getByRole('button', { name: /Abriendo pago/ }) as HTMLButtonElement)
        .disabled,
    ).toBe(true);

    pendingOpen.resolve();
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });
  });

  it('no abre el checkout ni anuncia el pago si la sesión cambió durante el SDK', async () => {
    const pendingOpen = deferred<void>();
    const openCheckout = vi.fn().mockReturnValue(pendingOpen.promise);
    const { onVerifying } = renderDialog({ openCheckout });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));

    const options = openCheckout.mock.calls[0][1] as { identity: () => unknown };
    // La persona cerró sesión en la pestaña con el checkout del proveedor abierto.
    sessionClock.version += 1;
    expect(options.identity()).toBe(false);
    pendingOpen.resolve();

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Volver a abrir el pago' })).toBeTruthy(),
    );
    expect(onVerifying).not.toHaveBeenCalled();

    // Reabrir el pago pendiente tampoco abre nada con la sesión cambiada.
    fireEvent.click(screen.getByRole('button', { name: 'Volver a abrir el pago' }));
    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledTimes(1));
    expect(openCheckout).toHaveBeenCalledTimes(1);
  });

  it('no anuncia el pago si el diálogo se cerró con el checkout abierto', async () => {
    const pendingOpen = deferred<void>();
    const openCheckout = vi.fn().mockReturnValue(pendingOpen.promise);
    const { onVerifying, unmount } = renderDialog({ openCheckout });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));

    unmount();
    pendingOpen.resolve();
    await new Promise((resolve) => {
      setTimeout(resolve, 20);
    });

    expect(onVerifying).not.toHaveBeenCalled();
  });

  it('no ofrece pagar cuando la verificación del estado falló', () => {
    renderDialog({ paymentBlocked: true });

    expect(screen.getByRole('status').textContent).toContain(
      'No pudimos verificar el estado de tu suscripción',
    );
    const submit = screen.getByRole('button', { name: 'Continuar al pago' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    const fieldset = screen.getByRole('group', {
      name: /Periodicidad del cobro/,
    }) as HTMLFieldSetElement;
    expect(fieldset.disabled).toBe(true);

    fireEvent.click(submit);

    expect(api.startSubscription).not.toHaveBeenCalled();
  });

  it('nombra cada periodicidad con su precio para lectores de pantalla', () => {
    renderDialog();

    // El nombre accesible junta nombre y precio sin repetir el texto visible.
    expect(screen.getByRole('radio', { name: 'Mensual: $ 49.900 / mes' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Trimestral: $ 134.730 / trimestre' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Anual: $ 479.040 / año' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
  });

  it('retomar sin respuesta no repite el POST hasta una lectura nueva y confirma la sesión', async () => {
    api.startPendingPayment.mockRejectedValueOnce(
      new ApiError(0, {
        status: 0,
        code: 'TIMEOUT',
        message: 'timeout del proveedor',
      }),
    );
    const { onVerify, render: rerender, openCheckout } = renderDialog({ lastReadCount: 1 });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    expect(
      await screen.findByText(/No recibimos la respuesta del pago pendiente/),
    ).toBeTruthy();
    // Se reconcilia el estado sin repetir el POST ni imprimir el texto técnico.
    expect(onVerify).toHaveBeenCalledTimes(1);
    expect(api.startPendingPayment).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/timeout del proveedor/)).toBeNull();
    const blocked = screen.getByRole('button', {
      name: 'Volver a abrir el pago',
    }) as HTMLButtonElement;
    expect(blocked.disabled).toBe(true);
    fireEvent.click(blocked);
    expect(api.startPendingPayment).toHaveBeenCalledTimes(1);

    // Una lectura posterior y exitosa desbloquea el reintento.
    rerender({ lastReadCount: 2 });
    const unlocked = screen.getByRole('button', {
      name: 'Volver a abrir el pago',
    }) as HTMLButtonElement;
    expect(unlocked.disabled).toBe(false);

    api.startPendingPayment.mockResolvedValue(session);
    fireEvent.click(unlocked);

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledTimes(2));
    // La sesión retomada se confirma a mano: no se entrega sola al SDK.
    expect(
      await screen.findByText(/No recibimos la respuesta cuando retomaste el pago/),
    ).toBeTruthy();
    expect(openCheckout).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y abrir el pago' }));

    await waitFor(() => expect(openCheckout).toHaveBeenCalledTimes(2));
    expect(openCheckout.mock.calls[1][0]).toEqual(session);
  });

  it('un 4xx al retomar muestra su mensaje directo, sin reconciliar ni bloquear', async () => {
    api.startPendingPayment.mockRejectedValue(
      new ApiError(409, {
        status: 409,
        code: 'NOTHING_TO_PAY',
        message: 'No hay un período pendiente de pago.',
      }),
    );
    const { onVerify } = renderDialog({ lastReadCount: 1 });

    fireEvent.click(screen.getByRole('button', { name: 'Continuar al pago' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a abrir el pago' }));

    expect(await screen.findByText(/No hay un período pendiente de pago/)).toBeTruthy();
    expect(screen.queryByText(/No recibimos la respuesta del pago pendiente/)).toBeNull();
    expect(onVerify).not.toHaveBeenCalled();
    const retry = screen.getByRole('button', { name: 'Reintentar' }) as HTMLButtonElement;
    expect(retry.disabled).toBe(false);

    fireEvent.click(retry);

    await waitFor(() => expect(api.startPendingPayment).toHaveBeenCalledTimes(2));
  });
});
