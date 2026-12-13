# Publicaciones: noticias y convocatorias

Contrato alineado con `/data/work/api-cu-planes` @ `feature/cu-planes`
(módulos `news` y `calls`, Cerbos `news.yaml`/`call.yaml`, catálogo de
capacidades y ADR-008) y con `/tmp/cu-planes.md`.

## Capacidades y permisos reales

| Acción | Capacidad (plan) | Permiso (Cerbos) | Alcance |
| --- | --- | --- | --- |
| Publicar noticia de sede | `noticias.crear` | `news:create` | `establishment` |
| Publicar noticia general | — | `news:create` | `platform` (Maestro) |
| Leer noticias | — | `news:read` | `establishment` / `platform` |
| Lanzar convocatoria desde reserva propia | `convocatorias.lanzar` | `call:create` | `own` |
| Leer convocatoria | — | `call:read` | `own` / `establishment` / `platform` |
| Adherirse | — | `call:join` | `own` / `platform` |

La UI evalúa plan y permiso por separado: `useCapabilities`
(`GET /establishments/:id/capabilities`) y `usePermissions`
(`GET /auth/me/permissions`). Si falta cualquiera, no se monta el formulario ni
se muestra la acción. La API sigue siendo la autoridad (`403 CAPABILITY_DENIED`
o el 403 de Cerbos). Las noticias generales no exigen capacidad: solo las
publica el Maestro con alcance de plataforma.

## Endpoints del API

### Noticias

```http
GET    /news                                  # generales, autenticado
POST   /news                                  # news:create plataforma
GET    /establishments/:establishmentId/news  # news:read
POST   /establishments/:establishmentId/news  # news:create + noticias.crear
```

```json
{
  "id": "uuid",
  "establishmentId": "uuid | null",
  "authorId": "uuid",
  "title": "3–160 caracteres",
  "body": "1–5000 caracteres",
  "publishedAt": "ISO-8601"
}
```

Listados paginados con `limit` (1–50, default 20) y `cursor`:
`{ items, nextCursor, hasMore }`. El API no expone `GET /news/:id`, ni
categoría, imagen, vigencia, estado o alcance: el modelo del cliente
(`NewsItem`) añade esos campos solo para la demo local.

### Convocatorias

```http
POST   /me/bookings/:bookingId/call   # call:create + convocatorias.lanzar
GET    /calls/:callId                 # call:read
POST   /calls/:callId/join            # call:join, 200
```

```json
{
  "id": "uuid",
  "establishmentId": "uuid",
  "bookingId": "uuid",
  "createdByUserId": "uuid",
  "description": "10–1000 caracteres",
  "slots": 1,
  "status": "open | closed | cancelled",
  "joinedCount": 0,
  "remainingSlots": 1,
  "createdAt": "ISO-8601",
  "participants": [{ "userId": "uuid", "joinedAt": "ISO-8601" }]
}
```

Reglas del servidor: solo el jugador de la reserva, reserva confirmada, una sola
convocatoria por reserva (409), cupos 1–50, unión idempotente en la negación
(409) y sin sobrecupo bajo bloqueo de fila. El organizador no ocupa cupo. No
existe todavía un endpoint de listado de convocatorias: la lista pública del
cliente es demo local y esa es la brecha principal para producción.

## Estado del cliente

- `src/mocks/ownerContentStore.ts` y `src/mocks/convocatoriasStore.ts` guardan
  el contenido en `localStorage` mientras el portal no consuma estos endpoints.
- El panel publica noticia de sede o general según permiso y capacidad, y oculta
  formulario y acción cuando falta.
- El listado público nunca muestra la siembra `demo: true`: solo lo publicado
  por el dueño, activo y vigente. Sin datos, el vacío es explícito.
- La convocatoria se lanza desde una reserva propia (`GET /me/bookings`) y la
  lista se cierra al completar cupos.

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

## SEO y compartir

`src/public/newsSeo.ts` aplica `title`, description, canonical, Open Graph,
Twitter y JSON-LD `NewsArticle` con los datos reales. Es una SPA: falta
prerender/SSR para indexación fiable. `src/lib/newsShare.ts` arma WhatsApp y
portapapeles sin inventar destinatarios.
