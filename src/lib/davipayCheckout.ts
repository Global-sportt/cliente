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
 */
export const openDavipayCheckout = async (
  session: DavipaySession,
  mode: 'onpage' | 'standard' = 'onpage',
): Promise<void> => {
  const scriptUrl = safeCheckoutUrl(session.checkout.checkoutScriptUrl);
  if (!scriptUrl || !session.checkout.sessionId) {
    throw new Error('La pasarela devolvió un checkout de DaviPay inválido.');
  }
  await loadScript(scriptUrl);
  const checkout = epayco().checkout.configure({
    sessionId: session.checkout.sessionId,
    type: mode,
    test: session.checkout.testMode,
  });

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

    checkout.open();
  });
};