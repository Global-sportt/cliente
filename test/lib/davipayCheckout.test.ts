import {
  sampleData,
  session,
  makeCases,
  makeOpenDavipayCheckout,
  makeCallback,
  mockSafeCheckoutUrl,
  mockSafeCheckoutUrl2,
  mockEmail,
  makeOpenDavipayCheckout2,
} from './mocks/davipayCheckout.mock';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openDavipayCheckout, safeCheckoutUrl } from '../../src/lib/davipayCheckout';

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

    await openDavipayCheckout(session, sampleData.standard);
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

  it.each(makeCases())(
    'bloquea el script no autorizado %s antes de cargarlo en planes', async checkoutScriptUrl => {
      const beforeOpen = vi.fn();
      await expect(openDavipayCheckout({checkout:{...session.checkout, testMode:false, checkoutScriptUrl}},
        sampleData.onpage,{beforeOpen})).rejects.toThrow(/checkout de DaviPay inválido/);
      expect(dom.byUrl.size).toBe(0);
      expect(beforeOpen).not.toHaveBeenCalled();
    },
  );

  it('no configura una sesión vencida después de cargar el script', async () => {
    const beforeOpen = vi.fn().mockRejectedValue(new Error('intento cerrado'));
    const promise = openDavipayCheckout(session, sampleData.onpage, {beforeOpen});
    await Promise.resolve();
    [...dom.byUrl.values()][0]?.emit('load');
    await expect(promise).rejects.toThrow('intento cerrado');
    expect(configure).not.toHaveBeenCalled();
  });

  it('rechaza una segunda apertura mientras otra pestaña tiene el bloqueo', async () => {
    const request = vi.fn((_name, _options, callback) => callback(null));
    vi.stubGlobal('navigator', {locks:{request}});
    await expect(openDavipayCheckout(session,sampleData.onpage,makeOpenDavipayCheckout())).rejects.toThrow(/otra pestaña/);
    expect(configure).not.toHaveBeenCalled();
  });

  it('no abre el checkout si la sesión cambia mientras espera el bloqueo de otra pestaña', async () => {
    let identity = 3;
    const request = vi.fn(async (_name: unknown, _options: unknown, callback: (lock: unknown) => Promise<boolean>) => {
      // El logout ocurre entre pedir el bloqueo y obtenerlo.
      identity = 4;
      return callback(makeCallback());
    });
    vi.stubGlobal('navigator', { locks: { request } });

    const promise = openDavipayCheckout(session, sampleData.onpage, {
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
    const promise = openDavipayCheckout(session, sampleData.onpage, { identity: () => identity });
    await Promise.resolve();
    identity = 8; // logout con el script en vuelo
    [...dom.byUrl.values()][0]?.emit('load');

    await expect(promise).resolves.toBe(false);
    expect(configure).not.toHaveBeenCalled();
  });

  it('no llama a open si la sesión cambió entre configurar y abrir', async () => {
    const open = vi.fn();
    configure.mockReturnValue({ setHooks: () => {}, open });
    const identity = vi.fn().mockReturnValueOnce(sampleData.response).mockReturnValueOnce(sampleData.response).mockReturnValue(sampleData.response2);

    const promise = openDavipayCheckout(session, sampleData.onpage, { identity });
    await Promise.resolve();
    [...dom.byUrl.values()][0]?.emit('load');

    await expect(promise).resolves.toBe(false);
    expect(configure).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });
});
describe('safeCheckoutUrl', () => {
  it('acepta solo http(s) sin credenciales', () => {
    expect(safeCheckoutUrl(mockSafeCheckoutUrl)).toBe(
      'https://checkout.example/checkout.js',
    );
    expect(safeCheckoutUrl(mockSafeCheckoutUrl2)).toBe(
      'http://localhost:8080/checkout.js',
    );
    expect(safeCheckoutUrl(sampleData.safeCheckoutUrlInput)).toBeNull();
    expect(safeCheckoutUrl(sampleData.safeCheckoutUrlInput2)).toBeNull();
    expect(safeCheckoutUrl(mockEmail)).toBeNull();
    expect(safeCheckoutUrl(sampleData.emptyText)).toBeNull();
    expect(safeCheckoutUrl(sampleData.safeCheckoutUrlValue)).toBeNull();
  });

  it('un checkout sin script válido no llega a cargar nada', async () => {
    const dom = installFakeDom();
    vi.stubGlobal('window', { ePayco: { checkout: { configure: vi.fn() } } });
    try {
      await expect(
        openDavipayCheckout(makeOpenDavipayCheckout2()),
      ).rejects.toThrow(/checkout de DaviPay inválido/);
      expect(dom.byUrl.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
