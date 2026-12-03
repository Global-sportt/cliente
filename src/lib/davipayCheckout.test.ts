import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardPaymentStartResponse } from '../api/cardPayments';
import { openDavipayCheckout } from './davipayCheckout';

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
});