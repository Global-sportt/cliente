import type * as PaymentFlowMockModule from './paymentFlowMock';

/**
 * Puerta de desarrollo al flujo de pago simulado.
 *
 * `src/mocks/paymentFlowMock.ts` contiene el store en memoria, la reserva demo
 * y los seeds (`MOCK-DEMO`, UUIDs fijos). Este módulo es el único punto que el
 * código de producción importa: no tiene datos ni efectos, y su implementación
 * entra por `import()` desde `main.tsx` solo cuando `import.meta.env.DEV` es
 * verdadero. Así el bundle de producción no contiene el store, los seeds ni las
 * constantes demo; la comprobación `npm run check:dist` lo verifica.
 *
 * En desarrollo el mock se instala antes de montar React, así que `paymentFlow()`
 * responde sincrónicamente desde el primer render. Fuera de desarrollo (o con
 * `VITE_PAYMENT_FLOW_MOCK=0`) devuelve `null` y el código sigue las rutas
 * reales contra la API.
 */
export type PaymentFlowMock = typeof PaymentFlowMockModule;

let installed: PaymentFlowMock | null = null;

/** Instala la implementación. Solo `main.tsx` (dev) y `src/test/setup.ts`. */
export function installPaymentFlowMock(module: PaymentFlowMock): void {
  installed = module;
}

/** Implementación activa del flujo simulado, o `null` si está apagado. */
export function paymentFlowMock(): PaymentFlowMock | null {
  if (!import.meta.env.DEV) return null;
  if (!installed || !installed.paymentFlowMockEnabled()) return null;
  return installed;
}
