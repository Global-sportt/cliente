# Planes y suscripciones: contrato que consume el portal

Fecha: 13 de diciembre de 2026 · Repo: `cliente` (front) · API auditada:
`Global-sportt/api`, rama `feature/cu-suscripciones` (`/data/work/api-cu-suscripciones`).

El portal no calcula precios, prorrateos ni estados de cobro: **todo lo que se muestra sale de
la API**. Un plan de pago se aplica **solo** cuando el webhook firmado del proveedor confirma el
pago; mientras tanto la sede conserva los límites del plan efectivo (Free). El portal nunca
simula un cobro ni declara un pago que el proveedor no confirmó.

## 1. Endpoints reales

| Endpoint | Autorización | Uso en el portal |
| --- | --- | --- |
| `GET /subscriptions/plans` | `@AuthenticatedOnly` | Catálogo comercial (`fetchPlanCatalog`) |
| `GET /establishments/:id/subscription` | `establishment:read` | Estado, períodos y último cargo |
| `POST /establishments/:id/subscription` | `establishment:update` | Contratar plan (`{ planId, periodicity }`) |
| `POST /establishments/:id/subscription/payment-session` | `establishment:update` | Pagar el período pendiente |
| `POST /establishments/:id/subscription/upgrade-quote` | `establishment:update` | Cotizar el ascenso (`{ planId }`) |
| `POST /establishments/:id/subscription/upgrade` | `establishment:update` | Activar la cotización (`{ quoteId, confirmed: true }`) |
| `POST /establishments/:id/subscription/downgrade` | `establishment:update` | Programar el descenso (`{ planId }`) |

No hay `pause` ni `resume`: la API pausa la suscripción cuando el proveedor rechaza el cobro y
la reactiva al confirmarse un pago. El portal no ofrece esas acciones.

`GET /establishments/:id/capabilities` (CU de planes) sigue alimentando el plan efectivo que
usan las rutas y el menú del panel.

## 2. Catálogo — `GET /subscriptions/plans`

```json
{
  "currency": "COP",
  "periodicities": ["monthly", "quarterly", "yearly"],
  "plans": [
    { "id": "free", "name": "Gratuito", "tier": 0, "prices": null,
      "limits": { "spaces": 1, "monthlyBookings": 50 } },
    { "id": "basic", "name": "Básico", "tier": 1,
      "prices": { "monthly": "49900", "quarterly": "134730", "yearly": "479040" },
      "limits": { "spaces": 3, "monthlyBookings": 500 } }
  ]
}
```

- El catálogo **exige sesión**: la vista `/planes` sin usuario no pide precios y remite al acceso.
- `prices: null` identifica al plan Free: no se contrata ni se cobra. Un plan sin `limits` o sin
  `id`/`name`/`tier` se descarta.
- `prices` va en la unidad mínima de la moneda; para COP esa unidad es el peso (`49900` son
  49.900 COP), así que el portal **no** divide entre 100 (`formatPlanAmount`).
- Si falta `plans` o llega vacío: `PLAN_CATALOG_CONTRACT_INVALID` (502).

## 3. Suscripción — `GET /establishments/:id/subscription`

```json
{
  "establishmentId": "est-1",
  "status": "active",
  "planId": "basic",
  "planName": "Básico",
  "effectivePlanId": "basic",
  "effectivePlanName": "Básico",
  "effectiveLimits": { "spaces": 3, "monthlyBookings": 500 },
  "periodicity": "monthly",
  "priceMinor": "49900",
  "currency": "COP",
  "currentPeriod": { "startsAt": "2026-12-01T12:00:00.000Z", "endsAt": "2027-01-01T12:00:00.000Z" },
  "nextChargeAt": "2027-01-01T12:00:00.000Z",
  "autoRenew": true,
  "cancelAtPeriodEnd": false,
  "autoChargeConsent": { "granted": true, "grantedAt": "2026-12-01T12:00:00.000Z", "revokedAt": null },
  "pendingChange": null,
  "consents": {
    "storedReference": { "granted": true, "grantedAt": "2026-12-01T12:00:00.000Z", "revokedAt": null },
    "maskedCardData": { "granted": false, "grantedAt": null, "revokedAt": "2026-12-05T12:00:00.000Z" }
  },
  "periods": [
    { "id": "p1", "startsAt": "…", "endsAt": "…", "dueAt": "…",
      "amountMinor": "49900", "currency": "COP", "status": "paid", "paidAt": "…" }
  ],
  "latestCharge": {
    "id": "c1", "reference": "ref-1", "status": "approved",
    "amountMinor": "49900", "currency": "COP",
    "providerStatus": "Aceptada", "createdAt": "…", "confirmedAt": "…"
  }
}
```

- `status`: `none` | `pending_payment` | `active` | `paused` | `expired`. Una sede que nunca
  contrató responde `none` con el plan Free y `periodicity`/`priceMinor` en `null`.
- `planId` es el plan **contratado**; `effectivePlanId` es el que la sede puede usar hoy. Con
  `pending_payment` el efectivo suele seguir siendo `free`: el portal lo dice y no adelanta el
  plan.
- `pendingChange` es el descenso programado (`{ planId, effectiveAt }`).
- Si falta cualquier campo obligatorio o `establishmentId` no coincide:
  `SUBSCRIPTION_CONTRACT_INVALID` / `SUBSCRIPTION_VENUE_MISMATCH` (502).

## 4. Contratación y cambios

`POST /establishments/:id/subscription` responde la **sesión de pago** del proveedor:

```json
{
  "subscriptionId": "sub-1", "chargeId": "chg-1", "reference": "ref-1",
  "amountMinor": "49900", "currency": "COP",
  "checkout": { "sessionId": "session-1", "checkoutScriptUrl": "https://…/checkout.js", "testMode": true }
}
```

- El portal abre el checkout de DaviPay con `sessionId` (`openDavipayCheckout`); nunca pide
  datos de tarjeta ni redirige a una URL inventada. Sin `sessionId` o con un script que no sea
  `http(s)`: `SUBSCRIPTION_CHECKOUT_*` (502).
- Al cerrar el checkout el portal **no** declara el pago: refresca la suscripción y muestra que
  el plan espera la confirmación del proveedor.
- La sesión solo publica `subscriptionId`, `chargeId`, `reference`, `amountMinor`, `currency` y
  `checkout`: **no trae el período**. El portal nunca hereda las fechas de «Mi plan» para esa
  sesión; enseña la referencia y el importe reales y, si el pago cambió o no se puede comprobar,
  exige una confirmación explícita antes de abrir el checkout.
- Un alta o un pago **sin respuesta** (red, timeout, 5xx) no se repite a ciegas: se refresca la
  suscripción y se puede retomar el período pendiente con su referencia e importe reales. Los
  `4xx` del contrato (`SUBSCRIPTION_ALREADY_EXISTS`, `NOTHING_TO_PAY`, …) se muestran tal cual.
- Ascenso en dos pasos: `upgrade-quote` devuelve el importe prorrateado del resto del ciclo
  (`amountMinor`, `remainingDays`, `expiresAt`); `upgrade` exige `confirmed: true` y cobra ese
  importe. El plan nuevo se aplica con el webhook.
- Descenso: `downgrade` programa el cambio al fin del ciclo pagado; bajar a `free` también
  cancela la renovación (`cancelAtPeriodEnd`).
- Repetir el alta con suscripción existente, o pagar sin período pendiente, responde 409: el
  portal muestra el mensaje de la API.

## 5. Reglas de presentación (`src/lib/plans.ts`)

- El aviso de mejora solo se pinta con plan efectivo `free` y **sin promociones vigentes**
  (`shouldShowUpgradeBanner`); nunca en un plan de pago.
- Un 404/501 del catálogo se informa como "la API todavía no publica el catálogo"; un 5xx nunca
  imprime el texto técnico del gateway (`planEndpointFailure`).
- Los estados de período y cargo se traducen con tablas explícitas; el portal no inventa
  estados intermedios.
