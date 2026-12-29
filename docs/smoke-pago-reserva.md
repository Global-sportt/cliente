# Smoke E2E del pago de reserva

Prueba reproducible de extremo a extremo sobre la **aplicación web compilada**
(`dist/`), con Chromium headless local. Cierra la brecha de ClickUp m3ar: el
recorrido del enlace del correo y de la ficha pública hasta el retorno de la
pasarela se ejercita en un navegador real, no solo con Testing Library.

## Ejecución

```bash
npm ci
npm run build
npm run smoke:booking-payment
```

- Requisitos: Node y las dependencias de desarrollo ya declaradas (`playwright`
  es una de ellas; no se añaden paquetes de producción). Si el navegador no está
  descargado en la máquina: `npx playwright install chromium`.
- Servidor: HTTP efímero en `127.0.0.1:<puerto aleatorio>` que sirve `dist/` y
  resuelve las rutas del SPA con `index.html`.
- Red: Playwright intercepta `**/api/v1/**`; no se llama a la API real, a
  DaviPay, a correo ni a base de datos. Los fixtures tienen forma de contrato y
  el script de DaviPay es un archivo local que simula el cierre del checkout.
- Evidencias: `smoke-artifacts/booking-payment-smoke.json` (resumen y tiempos) y
  capturas `fail-*.png` si algo falla. La carpeta está ignorada por git.
- Código de salida 0 solo si pasan todas las comprobaciones.

## Cobertura

| Escenario | Qué comprueba |
| --- | --- |
| `enlace-email-sin-sesion` | `/pagar/reserva/:id` sin sesión pide login, no consulta la reserva, ignora query manipulada y, tras autenticarse, vuelve al destino. |
| `ficha-sede` | La ficha `/sedes/:slug` enlaza solo la reserva propia pendiente de tarjeta de esa sede; el listado va filtrado por el servidor y no expone códigos ni importes. El enlace abre `/pagar/reserva/:id` con datos de la API. |
| `ficha-sin-enlace` | Sin reserva propia de tarjeta no aparece el enlace de pago. |
| `reserva-ajena` | Un id de otro jugador responde «no encontramos» sin revelar código ni importe. |
| `retorno-pasarela` | `/reservas/:id` distingue pagado, pendiente y fallido **desde la API**; ignora `?status=paid`; el reintento apunta a `/pagar/reserva/:id`. |
| `retorno-sin-sesion` | El retorno de la pasarela sin sesión pide login y conserva `/reservas/:id`. |
| `cerrar-pasarela` | Cerrar el checkout de DaviPay no comunica un pago: la página relee la reserva, avisa «Pago en proceso» y el retorno sigue pendiente. |
| `pago-confirmado` | Solo cuando la API confirma el cobro aparece «Pago exitoso» y el retorno muestra «Pago confirmado». |

La suite `test/pages/paymentJourney.integration.test.tsx` cubre el mismo contrato
a nivel de integración (16 tests). El smoke aporta el navegador real, la
navegación entre rutas, el arranque de la sesión y la carga del checkout; no
repite sus aserciones.

## Límites

- No hay backend ni webhook real: la confirmación del cobro se simula con la
  respuesta de `/me/bookings/:id`. No valida la máquina de estados del servidor
  ni la firma de DaviPay.
- El cierre del checkout es un fixture local; no se abre el checkout real de
  DaviPay ni se introducen datos de tarjeta.
- Solo se ejecuta Chromium headless. No cubre Safari/Firefox ni dispositivos
  móviles.
- El caso pendiente del checkout tarda ~17 s porque respeta la espera real de
  `waitForBookingConfirmation` (timeout 18 s).
- Las fixtures son estáticas por escenario; no prueban concurrencia, cupos ni
  expiración real de la reserva.
