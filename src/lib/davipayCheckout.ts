import type { CardPaymentStartResponse } from '../api/cardPayments';

function loadScript(url: string): Promise<void> {
  const existing = document.querySelector<HTMLScriptElement>(`script[data-davipay-src="${url}"]`);
  if (existing) {
    return existing.dataset.loaded === 'true'
      ? Promise.resolve()
      : new Promise((resolve, reject) => {
          existing.addEventListener('load', () => resolve(), { once: true });
          existing.addEventListener('error', () => reject(new Error('script_error')), { once: true });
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
      () => reject(new Error('No se pudo cargar el checkout de DaviPay.')),
      { once: true },
    );
    document.body.appendChild(script);
  });
}

type CheckoutHandle = { open: () => void };

interface EPaycoCheckoutApi {
  checkout: {
    configure: (options: {
      sessionId: string;
      type?: 'onpage' | 'standard';
      test?: boolean;
    }) => CheckoutHandle;
  };
}

function epayco(): EPaycoCheckoutApi {
  const lib = (window as unknown as { ePayco?: EPaycoCheckoutApi }).ePayco;
  if (!lib?.checkout?.configure) {
    throw new Error('La librería de DaviPay no está lista.');
  }
  return lib;
}

/**
 * Abre el checkout hospedado por DaviPay. Los datos de tarjeta nunca pasan por
 * el portal: solo usamos el `sessionId` que devuelve la API.
 */
export async function openDavipayCheckout(
  session: CardPaymentStartResponse,
  mode: 'onpage' | 'standard' = 'onpage',
): Promise<void> {
  await loadScript(session.checkout.checkoutScriptUrl);
  const checkout = epayco().checkout.configure({
    sessionId: session.checkout.sessionId,
    type: mode,
    test: session.checkout.testMode,
  });
  checkout.open();
}