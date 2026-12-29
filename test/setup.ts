/**
 * Node 22+ puede exponer un `localStorage` global experimental (vacío si no se
 * pasó `--localstorage-file`). Vitest omite entonces el Storage de jsdom y los
 * tests que persisten eventos se quedan sin almacenamiento. Recuperamos el de
 * jsdom cuando exista.
 */
interface JsdomGlobal {
  jsdom?: { window?: Window };
}

const jsdomWindow = (globalThis as unknown as JsdomGlobal).jsdom?.window;

if (
  typeof window !== 'undefined' &&
  typeof window.localStorage === 'undefined' &&
  jsdomWindow?.localStorage
) {
  Object.defineProperty(globalThis, 'localStorage', {
    value: jsdomWindow.localStorage,
    configurable: true,
  });
}

/**
 * Vitest corre en modo desarrollo, así que instala el flujo de pago simulado
 * igual que `main.tsx`: las pantallas lo leen por `paymentFlow()`. El import
 * estático vive solo aquí (y en `main.tsx`), nunca en código de producción.
 */
import { installPaymentFlowMock } from '../src/mocks/paymentFlow';
import * as paymentFlowMockModule from '../src/mocks/paymentFlowMock';

installPaymentFlowMock(paymentFlowMockModule);
