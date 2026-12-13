# CU chat — contrato temprano (cliente ↔ administrador)

Rama `feature/cu-chat` (desde `origin/develop`). Sin push ni PR todavía.

No existía `/tmp/cu-chat.md` ni un módulo de chat en `api-cu-chat` (`develop`):
este documento fija el contrato que consume el portal. La API debe
implementarlo tal cual; cualquier cambio se refleja primero aquí.

Convenciones: fechas ISO-8601 UTC (`2026-12-13T18:00:00.000Z`), montos como
string de enteros en la unidad mínima (`"25000"`), UUID v4 en path, `Bearer`
y scope de sede (`/establishments/:establishmentId/...`).

## 1. Hilo general por cliente y sede

Un hilo por par **(cliente, sede)**, independiente del chat de cada reserva.
El chat por reserva existente no se toca ni se mezcla: el hilo general no
transporta mensajes de reservas.

### `GET /establishments/:establishmentId/chat/thread`

Cliente autenticado, permiso `chat:read` (scope `own`). Devuelve **siempre** un
hilo, aunque no tenga mensajes (hilo vacío, `messages: []`, `id` estable o
`null` mientras no haya mensajes). Este GET nunca crea mensajes ni notifica.

```json
{
  "id": "uuid | null",
  "viewer": "client",
  "establishment": { "id": "uuid", "name": "Sede Norte", "timezone": "America/Bogota" },
  "client": { "id": "uuid", "displayName": "Ana", "avatarUrl": null },
  "status": "open",
  "readOnly": false,
  "unreadCount": 1,
  "lastMessage": { "id": "uuid", "body": "Hola…", "senderRole": "admin", "createdAt": "..." },
  "context": { "…": "ver §3" },
  "createdAt": "...",
  "updatedAt": "...",
  "messages": [ { "…": "ver §6" } ]
}
```

### `POST /establishments/:establishmentId/chat/thread/messages`

`chat:send`. Body `{ "body": "texto" }`, recortado en extremos, 1–1000
caracteres; vacío o más largo → 400 `VALIDATION_ERROR`. `201` con el mensaje
creado (`viewer` = `client`, `senderRole` = `client`). El primer POST crea el
hilo.

- Hilo en solo lectura (§4) → `409 CHAT_THREAD_READ_ONLY`.
- La API ignora cualquier `senderRole` enviado por el cliente.

### `POST /establishments/:establishmentId/chat/thread/read`

`chat:read`. Body `{ "lastMessageId": "uuid" }`. Marca leídos **solo** los
mensajes dirigidos al usuario y hasta ese id, incluido. Idempotente.

```json
{ "threadId": "uuid", "readAt": "2026-12-13T18:05:00.000Z", "unreadCount": 0 }
```

- `404 CHAT_MESSAGE_NOT_FOUND` si el mensaje no pertenece al hilo.
- `409 CHAT_THREAD_READ_ONLY` no aplica: marcar leído funciona siempre.

## 2. Bandeja del administrador

Todas exigen `chat:read` con scope `establishment`; enviar exige `chat:send`.

| Método | Ruta | Uso |
| --- | --- | --- |
| `GET` | `/establishments/:establishmentId/chat/threads` | Bandeja de la sede |
| `GET` | `/establishments/:establishmentId/chat/threads/:threadId` | Hilo completo |
| `POST` | `/establishments/:establishmentId/chat/threads/:threadId/messages` | Enviar respuesta |
| `POST` | `/establishments/:establishmentId/chat/threads/:threadId/read` | Marcar leído |

Lista: `?filter=pending|all` (default `pending`), `?limit=1..100` (default 50).
Orden: `updatedAt` descendente. `pending` = el último mensaje es del cliente
(el administrador debe responder). `unreadCount` cuenta los mensajes del
cliente que el usuario autenticado no ha leído; un mensaje propio nunca sube el
contador. Un hilo de otra sede responde `404 CHAT_THREAD_NOT_FOUND`, nunca 403,
para no revelar hilos ajenos.

Enviar y marcar leído comparten las reglas de §1 (validación, solo lectura,
idempotencia). En la bandeja el mensaje creado lleva `senderRole` = `admin`.

## 3. Contexto de reserva (solo lectura)

El hilo adjunta la **última reserva del cliente en la sede**: la activa más
reciente (`pending_payment|confirmed|checked_in`); si no hay activa, la más
reciente en cualquier estado. Es solo contexto; no hay mensajes por reserva.

```json
"context": {
  "bookingId": "uuid",
  "publicCode": "ABC123",
  "space": { "id": "uuid", "name": "Cancha 1" },
  "startsAt": "2026-12-20T14:00:00.000Z",
  "endsAt": "2026-12-20T15:00:00.000Z",
  "status": "confirmed",
  "paymentMethod": "cash",
  "paymentStatus": "pending",
  "totalMinor": "25000",
  "currency": "COP"
}
```

Sin reservas del cliente en la sede: `"context": null`.

## 4. Solo lectura al cerrar o cancelar

`status` = `open|closed`; `readOnly` es `true` exactamente cuando
`status` = `closed`. Se cierra cuando:

- la reserva del contexto está en estado terminal (`cancelled`, `expired`,
  `completed`, `no_show`), o
- la sede está `suspended`.

El historial sigue visible. Enviar responde `409 CHAT_THREAD_READ_ONLY`; el
portal deshabilita el compositor y explica el motivo. Un hilo sin reserva nunca
se cierra por esa causa. Marcar leído sigue permitido.

## 5. Permisos y caché

- `chat:read` y `chat:send` entran en el catálogo Cerbos y en
  `GET /auth/me/permissions`; scopes `own` (cliente sobre su hilo) y
  `establishment` (administrador/dueño sobre la bandeja).
- Sin `chat:read` → `403`; sin `chat:send` → `403` al enviar (el portal oculta
  el compositor, no solo deshabilita).
- Portal: snapshot por `establishmentId + version` (como el resto del panel).
  Login, logout y cambio de usuario vacían la caché completa. Al cambiar de
  sede se vacía la caché de permisos y se borran los datos de chat de la sede
  anterior, de modo que ninguna respuesta antigua se sirve a otra sede.

## 6. Mensaje

```json
{
  "id": "uuid",
  "threadId": "uuid",
  "body": "texto",
  "senderRole": "client | admin",
  "author": { "id": "uuid", "displayName": "Ana", "avatarUrl": null },
  "createdAt": "2026-12-13T18:00:00.000Z",
  "readAt": null
}
```

`messages` llega en orden ascendente (`createdAt`, `id` como desempate).
`readAt` es el momento en que el **lector** de ese mensaje lo leyó (para los
mensajes propios suele ser `null`).

## 7. Extensión de la reserva para el portal

El detalle del cliente `GET /me/bookings/:bookingId` debe incluir, además de
los campos actuales, `establishment { id, name, timezone }`,
`space { id, name }` y `paymentStatus` (`pending|paid|refunded|not_required`),
porque el detalle de la reserva muestra cancha, fecha, horario, estado y pago
sin llamadas adicionales.

## Portal (implementado en esta rama)

- Cliente: `/cuenta/reservas` (lista), `/cuenta/reservas/:bookingId` (detalle
  con “Hablar con el administrador” si la reserva está activa) y
  `/cuenta/chat/:establishmentId` (hilo general, contexto de solo lectura,
  marcado de leído y compositor oculto sin `chat:send` o en solo lectura).
- Administrador: `/panel/chat` (pendientes de la sede, filtro `pending|all`,
  contexto cancha/fecha/horario/estado/pago, envío, marcado de leído, refresco
  y solo lectura al cerrar o cancelar). La entrada del menú solo aparece con
  `chat:read` de alcance `establishment`.
- Toda la superficie HTTP del portal vive en `src/api/chat.ts`; si la API
  aterriza con otro sobre o rutas, se adapta ahí sin tocar las pantallas.
- Login/logout y cambio de usuario vacían la caché de react-query y la de
  permisos (AuthProvider). El cambio de sede en el panel elimina los hilos de
  la sede anterior y la caché de permisos (`useChatVenueScope`).

## Pendientes conocidos

- Módulo de chat en `api-cu-chat` (endpoints §1–§2, permisos §5) sin
  implementar en `develop`: el portal se construye contra este contrato y sus
  pruebas lo verifican con transporte simulado.
- La extensión del detalle de reserva (§7) es opcional en el portal: si la API
  aún no envía `establishment`, `space` y `paymentStatus`, la pantalla muestra
  los datos base sin romperse.
- Sin adjuntos, sin typing indicator, sin push por mensaje nuevo.
- El refresco es manual (botón) más el `refetch` de react-query; no hay
  streaming ni polling en esta entrega.
