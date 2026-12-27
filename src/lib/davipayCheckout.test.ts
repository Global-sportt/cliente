import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardPaymentStartResponse } from '../api/cardPayments';
import { openDavipayCheckout, safeCheckoutUrl } from './davipayCheckout';

type FakeScript = {
  src: string;
  async: boolean;
  dataset: Record<string, string>;
  addEventListener: (type: string, fn: () => void, opts?: { once?: boolean }) => void;
  remove: () => void;
  removeEventListener: (type: string, fn: () => void) => void;
  emit: (type: 'load' | 'error') => void;
};

function installFakeDom() {
  const byUrl = new Map<string, FakeScript>();

  const makeScript = (): FakeScript => {
    const listeners: Record<'load' | 'error', Set<() => void>> = {
      load: new Set(),
      error: new Set(),
    };
    const script: FakeScript = {
      src: '',
      async: false,
      dataset: {},
      addEventListener(type, fn) {
        if (type === 'load' || type === 'error') listeners[type].add(fn);
      },
      removeEventListener(type, fn) {
        listeners[type as 'load' | 'error']?.delete(fn);
      },
      remove() {
        byUrl.delete(script.src);
      },
      emit(type) {
        for (const fn of listeners[type]) fn();
      },
    };
    return script;
  };

  const body = {
    appendChild(script: FakeScript) {
      script.dataset.davipaySrc = script.src;
      byUrl.set(script.src, script);
    },
  };

  vi.stubGlobal('document', {
    createElement: () => makeScript(),
    querySelector: (selector: string) => {
      const match = selector.match(/data-davipay-src="([^"]+)"/);
      if (!match) return null;
      return byUrl.get(match[1]) ?? null;
    },
    body,
  });

  return { byUrl, makeScript, body };
}

const session: CardPaymentStartResponse = {
  paymentId: 'pay-1',
  reference: 'REF',
  status: 'pending',
  currency: 'COP',
  bookingAmountMinor: '1',
  platformFeeMinor: '0',
  gatewayFeeEstimatedMinor: '0',
  totalMinor: '1',
  internationalCardsAllowed: true,
  checkout: {
    sessionId: 'sess-1',
    checkoutScriptUrl: 'https://checkout.example/checkout.js',
    testMode: true,
  },
};

describe('openDavipayCheckout', () => {
  let dom: ReturnType<typeof installFakeDom>;
  let configure: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    dom = installFakeDom();
    let hooks: { onResponse?: () => void } = {};
    configure = vi.fn(() => ({
      setHooks: (next: typeof hooks) => {
        hooks = next;
      },
      open: () => hooks.onResponse?.(),
    }));
    vi.stubGlobal('window', {
      ePayco: {
        checkout: { configure },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('carga el script y abre el checkout', async () => {
    const promise = openDavipayCheckout(session);
    await Promise.resolve();
    const script = [...dom.byUrl.values()][0];
    expect(script?.src).toBe(session.checkout.checkoutScriptUrl);
    script?.emit('load');
    await promise;
    expect(configure).toHaveBeenCalledWith({
      sessionId: session.checkout.sessionId,
      type: 'onpage',
      test: true,
    });
  });

  it('reutiliza un script ya cargado', async () => {
    const existing = dom.makeScript();
    existing.src = session.checkout.checkoutScriptUrl;
    existing.dataset.davipaySrc = existing.src;
    existing.dataset.loaded = 'true';
    dom.byUrl.set(existing.src, existing);

    await openDavipayCheckout(session, 'standard');
    expect(configure).toHaveBeenCalledWith(expect.objectContaining({ type: 'standard' }));
  });

  it('falla si la librería no está en window', async () => {
    vi.stubGlobal('window', {});
    const promise = openDavipayCheckout(session);
    await Promise.resolve();
    const script = [...dom.byUrl.values()][0];
    script?.emit('load');
    await expect(promise).rejects.toThrow(/DaviPay no está lista/);
  });

  it('rechaza cuando el script no carga', async () => {
    const promise = openDavipayCheckout(session);
    await Promise.resolve();
    const script = [...dom.byUrl.values()][0];
    script?.emit('error');
    await expect(promise).rejects.toThrow(/No se pudo cargar el checkout/);
  });

  it.each(['http://checkout.epayco.co/checkout-v2.js','https://otro.example/script.js','/checkout.js'])(
    'bloquea el script no autorizado %s antes de cargarlo en planes', async checkoutScriptUrl => {
      const beforeOpen = vi.fn();
      await expect(openDavipayCheckout({checkout:{...session.checkout, testMode:false, checkoutScriptUrl}},
        'onpage',{beforeOpen})).rejects.toThrow(/checkout de DaviPay inválido/);
      expect(dom.byUrl.size).toBe(0);
      expect(beforeOpen).not.toHaveBeenCalled();
    },
  );

  it('no configura una sesión vencida después de cargar el script', async () => {
    const beforeOpen = vi.fn().mockRejectedValue(new Error('intento cerrado'));
    const promise = openDavipayCheckout(session, 'onpage', {beforeOpen});
    await Promise.resolve();
    [...dom.byUrl.values()][0]?.emit('load');
    await expect(promise).rejects.toThrow('intento cerrado');
    expect(configure).not.toHaveBeenCalled();
  });

  it('rechaza una segunda apertura mientras otra pestaña tiene el bloqueo', async () => {
    const request = vi.fn((_name, _options, callback) => callback(null));
    vi.stubGlobal('navigator', {locks:{request}});
    await expect(openDavipayCheckout(session,'onpage',{lockKey:'test'})).rejects.toThrow(/otra pestaña/);
    expect(configure).not.toHaveBeenCalled();
  });

  it('no abre el checkout si la sesión cambia mientras espera el bloqueo de otra pestaña', async () => {
    let identity = 3;
    const request = vi.fn(async (_name: unknown, _options: unknown, callback: (lock: unknown) => Promise<boolean>) => {
      // El logout ocurre entre pedir el bloqueo y obtenerlo.
      identity = 4;
      return callback({ name: 'test' });
    });
    vi.stubGlobal('navigator', { locks: { request } });

    const promise = openDavipayCheckout(session, 'onpage', {
      lockKey: 'test',
      identity: () => identity,
    });
    await Promise.resolve();
    [...dom.byUrl.values()][0]?.emit('load');

    await expect(promise).resolves.toBe(false);
    expect(configure).not.toHaveBeenCalled();
  });

  it('no abre nada si la sesión cambió mientras cargaba el script', async () => {
    let identity = 7;
    const promise = openDavipayCheckout(session, 'onpage', { identity: () => identity });
    await Promise.resolve();
    identity = 8; // logout con el script en vuelo
    [...dom.byUrl.values()][0]?.emit('load');

    await expect(promise).resolves.toBe(false);
    expect(configure).not.toHaveBeenCalled();
  });

  it('no llama a open si la sesión cambió entre configurar y abrir', async () => {
    const open = vi.fn();
    configure.mockReturnValue({ setHooks: () => {}, open });
    const identity = vi.fn().mockReturnValueOnce(1).mockReturnValueOnce(1).mockReturnValue(2);

    const promise = openDavipayCheckout(session, 'onpage', { identity });
    await Promise.resolve();
    [...dom.byUrl.values()][0]?.emit('load');

    await expect(promise).resolves.toBe(false);
    expect(configure).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });
});
describe('safeCheckoutUrl', () => {
  it('acepta solo http(s) sin credenciales', () => {
    expect(safeCheckoutUrl('https://checkout.example/checkout.js')).toBe(
      'https://checkout.example/checkout.js',
    );
    expect(safeCheckoutUrl('http://localhost:8080/checkout.js')).toBe(
      'http://localhost:8080/checkout.js',
    );
    expect(safeCheckoutUrl('javascript:alert(1)')).toBeNull();
    expect(safeCheckoutUrl('data:text/html,<script></script>')).toBeNull();
    expect(safeCheckoutUrl('https://user:pass@checkout.example/x.js')).toBeNull();
    expect(safeCheckoutUrl('')).toBeNull();
    expect(safeCheckoutUrl(42)).toBeNull();
  });

  it('un checkout sin script válido no llega a cargar nada', async () => {
    const dom = installFakeDom();
    vi.stubGlobal('window', { ePayco: { checkout: { configure: vi.fn() } } });
    try {
      await expect(
        openDavipayCheckout({
          checkout: {
            sessionId: 'sess-1',
            checkoutScriptUrl: 'javascript:alert(1)',
            testMode: true,
          },
        }),
      ).rejects.toThrow(/checkout de DaviPay inválido/);
      expect(dom.byUrl.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
