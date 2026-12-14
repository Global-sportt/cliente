# Publicaciones: noticias y convocatorias

Contrato alineado con `/data/work/api-cu-planes` @ `4b03d8b`
(`feature/cu-planes`: módulos `news` y `calls`, feed público, Cerbos
`news.yaml`/`call.yaml`, catálogo de capacidades y ADR-008) y con
`/tmp/cu-feed.md`.

## Capacidades y permisos reales

| Acción | Capacidad (plan) | Permiso (Cerbos) | Alcance |
| --- | --- | --- | --- |
| Publicar noticia de sede | `noticias.crear` | `news:create` | `establishment` |
| Publicar noticia general | — | `news:create` | `platform` (Maestro) |
| Leer noticias | — | `news:read` | `establishment` / `platform` |
| Lanzar convocatoria desde reserva propia | `convocatorias.lanzar` | `call:create` | `own` |
| Listar convocatorias abiertas | — | `call:read` | `own` / `establishment` / `platform` |
| Adherirse | — | `call:join` | `own` / `platform` |

La UI evalúa plan y permiso por separado: `useCapabilities`
(`GET /establishments/:id/capabilities`) y `usePermissions`
(`GET /auth/me/permissions`). Publicar en una sede exige permiso de sede **y**
capacidad; si falta cualquiera no se monta el formulario. Una noticia general
solo exige `news:create` de plataforma: el API no le pide capacidad.

El jugador que lanza una convocatoria no es miembro de la sede donde reservó, así
que `GET /establishments/:id/capabilities` puede responderle 403. En ese caso el
cliente **no** oculta el formulario: deja la decisión al servidor
(`403 CAPABILITY_DENIED` → «El plan de esta sede no incluye convocatorias»).

## Endpoints del API

### Noticias

```http
GET    /public/news                           # público, sin token
GET    /public/news/:id                       # público, sin token
GET    /news                                  # generales, autenticado
POST   /news                                  # news:create plataforma
GET    /establishments/:establishmentId/news  # news:read
POST   /establishments/:establishmentId/news  # news:create + noticias.crear
```

```json
{
  "id": "uuid",
  "establishmentId": "uuid | null",
  "title": "3–160 caracteres",
  "body": "1–5000 caracteres",
  "publishedAt": "ISO-8601",
  "endsAt": "ISO-8601 | null",
  "authorId": "uuid (solo rutas autenticadas)"
}
```

`POST` acepta `title`, `body` y `endsAt` opcional (ISO-8601 futuro; sin valor la
noticia no caduca). Listados paginados con `limit` (1–50, default 20) y `cursor`:
`{ items, nextCursor, hasMore }`.

El feed público solo sirve noticias `active`, publicadas y vigentes, de sedes
activas; `authorId` no viaja. `GET /public/news/:id` responde 404
`NEWS_NOT_FOUND` cuando la noticia no existe o no es visible (y 400 si el id no
es UUID). No hay categoría, imagen, estado editable ni `PUT`/`DELETE`.

### Convocatorias

```http
GET    /calls                          # call:read, solo status = open
POST   /me/bookings/:bookingId/call    # call:create + convocatorias.lanzar
GET    /calls/:callId                  # call:read
POST   /calls/:callId/join             # call:join, 200
```

Listado (`GET /calls?limit=&cursor=&establishmentId=`), sin datos personales:

```json
{
  "id": "uuid",
  "establishmentId": "uuid",
  "description": "10–1000 caracteres",
  "slots": 2,
  "status": "open",
  "joinedCount": 1,
  "remainingSlots": 1,
  "createdAt": "ISO-8601",
  "joinedByMe": false,
  "organizedByMe": false
}
```

Detalle y respuestas de alta/unión (`CallResponse`): añaden `bookingId`,
`createdByUserId` y `participants` (`userId`, `joinedAt`).

Reglas del servidor: solo el jugador de la reserva, reserva confirmada, una sola
convocatoria por reserva (409), cupos 1–50, unión idempotente en la negación
(409) y sin sobrecupo bajo bloqueo de fila. El organizador no ocupa cupo.

## Estado del cliente

- Noticias y convocatorias van por HTTP (`src/api/news.ts`, `src/api/calls.ts`).
  No queda `localStorage` para ellas.
- Promociones y códigos también van por HTTP (`src/api/discounts.ts`, contra
  `GET/POST /establishments/:id/promotions` y `.../discount-codes`). El
  `src/mocks/ownerContentStore.ts` que las guardaba en `localStorage` quedó sin
  consumidores en estas pantallas. El calendario del panel aún guarda eventos
  en `localStorage` mediante `ownerEventsStore.ts`.
- El panel lista las noticias de la sede (`GET /establishments/:id/news`) y, si
  el permiso es de plataforma, las generales (`GET /news`). No ofrece editar,
  desactivar ni borrar porque el API no tiene esos endpoints.
- El listado público usa `GET /public/news`, pagina con «Cargar más» y conserva
  vacíos y errores explícitos; el alcance (General/Sede) se deriva de
  `establishmentId`.
- La convocatoria se lanza desde una reserva propia (`GET /me/bookings`), la
  lista sale de `GET /calls` y se refresca tras alta o adhesión; los 409 se
  muestran con su propio texto.

## Integración de la landing

```tsx
import { NewsSpotlight, toNewsSummary } from '…/src/components/public';

<NewsSpotlight
  items={items.map(toNewsSummary)}
  title="Noticias de las sedes"
  hrefFor={(item) => `/noticias/${item.id}`}
  limit={3}
/>
```

`NewsSpotlight` no depende de router, store ni Axios; con `onSelect` el
integrador maneja su propio enrutado. `src/components/public/index.ts` es la
superficie exportable. El mismo bloque se usa en el inicio público del portal.
`NewsSummary` proyecta `id`, `title`, `summary`, `scope`, `publishedAt` y `href`:
solo campos que el API devuelve.

## SEO y compartir

`src/public/newsSeo.ts` aplica `title`, description, canonical, Open Graph,
Twitter y JSON-LD `NewsArticle` con los datos reales (`publishedAt`,
`articleSection` = General/Sede). Es una SPA: falta prerender/SSR para
indexación fiable. `src/lib/newsShare.ts` arma WhatsApp y portapapeles sin
inventar destinatarios.

## Brechas conocidas

1. `GET /calls` no expone la fecha del partido ni `bookingId`: la tarjeta muestra
   la fecha de publicación, no el horario de la reserva.
2. El panel no puede editar, desactivar ni borrar noticias (no hay endpoints).
3. SEO en cliente: falta prerender/SSR en el despliegue.
4. Los eventos del calendario del panel siguen en el almacenamiento local del navegador.
