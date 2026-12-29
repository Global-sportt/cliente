/**
 * Sesión de checkout ya creada por la API (reserva o inscripción): el portal
 * solo necesita el `sessionId`, el script del proveedor y el modo de pruebas.
 * La forma es la del contrato real: `sessionId` + `checkoutScriptUrl`; no hay
 * una URL de redirección que el portal pueda usar directamente.
 */
import type { CardPaymentStartResponse } from '../api/cardPayments';

export type DavipayCheckoutSession = {
  sessionId: string;
  checkoutScriptUrl: string;
  testMode: boolean;
};

/**
 * Solo acepta enlaces http(s): nunca `javascript:` ni `data:`.
 */
export function safeCheckoutUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  try {
    const origin =
      typeof window !== 'undefined' ? window.location?.origin : undefined;
    const url = new URL(raw, origin ?? 'https://localhost');
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/**
 * Forma mínima de una sesión de pago ya creada por la API. La comparten el
 * cobro de una reserva y el de una suscripción: el portal solo necesita el
 * `sessionId`, el script del proveedor y el modo de pruebas.
 */
export type DavipaySession =
  | CardPaymentStartResponse
  | {
      checkout: {
        sessionId: string;
        checkoutScriptUrl: string;
        testMode: boolean;
      };
    };

const loadScript = (url: string): Promise<void> => {
  const existing = document.querySelector<HTMLScriptElement>(`script[data-davipay-src="${url}"]`);
  if (existing) {
    if (existing.dataset.loaded === 'true') {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const onLoad = () => {
        existing.removeEventListener('load', onLoad);
        existing.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        existing.removeEventListener('load', onLoad);
        existing.removeEventListener('error', onError);
        existing.remove();
        reject(new Error('No se pudo cargar el checkout de DaviPay.'));
      };
      existing.addEventListener('load', onLoad, { once: true });
      existing.addEventListener('error', onError, { once: true });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.dataset.davipaySrc = url;
    script.addEventListener(
      'load',
      () => {
        script.dataset.loaded = 'true';
        resolve();
      },
      { once: true },
    );
    script.addEventListener(
      'error',
      () => {
        script.remove();
        reject(new Error('No se pudo cargar el checkout de DaviPay.'));
      },
      { once: true },
    );
    document.body.appendChild(script);
  });
};

type CheckoutHooks = {
  onResponse?: (response: unknown) => void;
  onErrors?: (error: unknown) => void;
  onClosed?: (errors: unknown) => void;
};

export type DavipayOpenOptions = {
  /**
   * Identidad de la sesión que pidió el checkout (por ejemplo la versión de
   * sesión del cliente). Se lee antes de cargar el script y otra vez antes de
   * configurar y de abrir: si cambió, hubo logout o cambio de usuario mientras
   * cargaba, y el checkout no se abre.
   */
  identity?: () => unknown;
  beforeOpen?: () => Promise<void>;
  lockKey?: string;
};

type CheckoutHandle = {
  open: () => void;
  setHooks?: (hooks: CheckoutHooks) => void;
};

interface EPaycoCheckoutApi {
  checkout: {
    configure: (options: {
      sessionId: string;
      type?: 'onpage' | 'standard';
      test?: boolean;
    }) => CheckoutHandle;
  };
}

const epayco = (): EPaycoCheckoutApi => {
  const lib = (window as unknown as { ePayco?: EPaycoCheckoutApi }).ePayco;
  if (!lib?.checkout?.configure) {
    throw new Error('La librería de DaviPay no está lista.');
  }
  return lib;
};

/**
 * Abre el checkout hospedado por DaviPay. Los datos de tarjeta nunca pasan por
 * el portal: solo usamos el `sessionId` que devuelve la API.
 *
 * Devuelve `true` si el checkout llegó a abrirse y `false` si no se abrió
 * porque la sesión cambió (logout) mientras cargaba el script. Los llamadores
 * que no pasan `options.identity` mantienen el comportamiento anterior.
 */
export const openDavipayCheckout = async (
  session: DavipaySession,
  mode: 'onpage' | 'standard' = 'onpage',
  options: DavipayOpenOptions = {},
): Promise<boolean> => {
  // La identidad se captura antes de pedir el bloqueo: si la sesión termina
  // mientras espera el turno, la comprobación posterior debe seguir comparando
  // contra la identidad original y no contra una ya vencida.
  const startedWith = options.identity?.();

  if (options.lockKey && typeof navigator !== 'undefined' && navigator.locks) {
    const { lockKey, ...rest } = options;
    return navigator.locks.request(lockKey, { ifAvailable: true }, async (lock) => {
      if (!lock) throw new Error('Este pago ya está abierto en otra pestaña.');
      return openWithIdentity(session, mode, rest, startedWith);
    });
  }
  return openWithIdentity(session, mode, options, startedWith);
};

async function openWithIdentity(
  session: DavipaySession,
  mode: 'onpage' | 'standard',
  options: DavipayOpenOptions,
  startedWith: unknown,
): Promise<boolean> {
  const scriptUrl = safeCheckoutUrl(session.checkout.checkoutScriptUrl);
  const pinned = import.meta.env.VITE_DAVIPAY_CHECKOUT_SCRIPT_URL ||
    'https://checkout.epayco.co/checkout-v2.js';
  const verifyScript = options.beforeOpen && (import.meta.env.PROD || !session.checkout.testMode);
  if (!scriptUrl || !session.checkout.sessionId || (verifyScript &&
      (!scriptUrl.startsWith('https://') || scriptUrl !== pinned || session.checkout.checkoutScriptUrl !== pinned))) {
    throw new Error('La pasarela devolvió un checkout de DaviPay inválido.');
  }
  await loadScript(scriptUrl);
  // El script tarda: si el logout ocurrió mientras cargaba, esta sesión ya no
  // existe y abrir la pasarela cobraría a nombre de nadie.
  if (identityChanged(options, startedWith)) return false;
  if (options.beforeOpen) {
    await options.beforeOpen();
    if (identityChanged(options, startedWith)) return false;
  }
  const checkout = epayco().checkout.configure({
    sessionId: session.checkout.sessionId,
    type: mode,
    test: session.checkout.testMode,
  });

  let opened = false;
  await new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    checkout.setHooks?.({
      onResponse: () => finish(),
      onErrors: () => finish(),
      onClosed: () => finish(),
    });

    // Última comprobación justo antes de abrir: entre el script y este punto
    // también puede haber terminado la sesión.
    if (identityChanged(options, startedWith)) {
      finish();
      return;
    }

    opened = true;
    checkout.open();
  });
  return opened;
}

function identityChanged(options: DavipayOpenOptions, startedWith: unknown): boolean {
  if (!options.identity) return false;
  return !Object.is(options.identity(), startedWith);
}