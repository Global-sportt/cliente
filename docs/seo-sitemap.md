# Catálogo público: contrato real, ficha, pago y sitemap

Este documento fija lo que el portal **verificó** contra los servicios y cómo
se comporta cuando algo no existe. Sustituye los supuestos anteriores (cursor,
`spacesCount`, `distanceMeters` y enlaces de pago «públicos»).

## 1. Contrato verificado

Fuentes: `api-cu-geo` en `c562dd6` y `api-cu-cuentas` (integra el mismo módulo
`establishments`).

| Tema | Contrato real |
| --- | --- |
| Listado | `GET /public/establishments?city&sport&page&pageSize&latitude&longitude` → `{ items, page, pageSize, total, totalPages }` |
| Paginación | Solo `page` (≥1) y `pageSize` (1–48, 12 por defecto). **No existe cursor ni `limit`.** |
| Distancia | El servicio envía `distanceKm` (o `null`); no se calcula en el portal |
| Filtros | `GET /public/establishments/filters` → `{ cities[], sports[] }` con `count` |
| Ficha | `GET /public/establishments/:slug` (404 si no está activa) |
| Branding | `logoUrl`, `primaryColor`, `secondaryColor`, `bannerUrl` (todos `string \| null`, aceptan `https` o asset `/…`) |
| Horarios | `spaces[].operatingHours[] = { dayOfWeek, opensAtMinutes, closesAtMinutes }`, `dayOfWeek` 0 = domingo … 6 = sábado |
| Fotos | Listado: `photoUrl` (una). Ficha: `photos[]` y `spaces[].photoUrl` (= `presentationImageUrl`) |
| Reservado | `transferKey`, estado de geocodificación y hash nunca salen en la ficha |

`src/api/geo.ts` normaliza exactamente esos campos. Ya no negocia cursor ni
inventa `distanceKm`, `latitude`/`longitude` del listado (el resumen no los
trae) ni `spacesCount` (no existe).

## 2. Paginación sin recorrer de más

- Listado y páginas de ciudad/deporte: `page` + `pageSize` del contrato, con
  «Cargar más»; se detiene cuando `page >= totalPages`.
- Facetas: se usa `/public/establishments/filters`. Solo si ese endpoint falla
  se derivan del catálogo, con tope `MAX_FACET_PAGES = 3` (no se pagina el
  catálogo completo para armar los selectores).

## 3. Enlace de pago desde la ficha

`/pagar/reserva/:id` resuelve la reserva con `GET /me/bookings/:id`, es decir
**solo para el jugador dueño de la sesión**. Por eso la ficha pública:

- No ofrece ningún enlace de pago a visitantes anónimos.
- Con sesión, consulta `GET /me/bookings?status=pending_payment` (tope
  `MY_PENDING_BOOKING_MAX_PAGES = 3` páginas de 50) y muestra «Pagar mi
  reserva» únicamente si hay una reserva `pending_payment`, de pago con
  tarjeta y de **esa** sede.
- No publica código, fecha ni importe de la reserva: solo el enlace.
- Un 401/403/404 se trata como «sin reserva»; otros fallos no rompen la ficha.

## 4. Descarga de la app

`src/lib/appLinks.ts` replica la configuración de `cliente-cu-sitio`
(`VITE_APP_IOS_URL`, `VITE_APP_ANDROID_URL`, `VITE_APP_WEB_URL`). Cada
plataforma es independiente: sin URL se muestra «Próximamente», nunca un enlace
roto.

## 5. Sitemap XML verificable

`npm run sitemap` ejecuta `scripts/generate-sitemap.ts` (vía `vite-node`) y
escribe en `dist/`:

- `dist/sitemap.xml`: rutas fijas (`/sedes`, `/mapa-del-sitio`), ciudades y
  deportes de `/public/establishments/filters` y una entrada
  `/sedes/:slug` por sede del catálogo real.
- `dist/robots.txt`: bloquea `/panel`, `/cuenta` y `/pagar/` y anuncia el
  sitemap.

Reglas:

- **No se inventan ciudades ni sedes.** Si `SITEMAP_API_URL` no está definido o
  el API falla, el sitemap queda con las rutas fijas y el script lo informa por
  stdout; el build no se rompe.
- El recorrido está acotado (`MAX_PAGES = 40`) y sigue `totalPages`, así que no
  pagina de más.
- Variables: `SITEMAP_SITE_URL` (por defecto `https://globalsport.co`) y
  `SITEMAP_API_URL` (o `VITE_API_BASE_URL`).
- `npm run build` encadena `tsc --noEmit`, `vite build` y `npm run sitemap`.

### Fallback cuando la SPA no tiene servidor que responda estados

El portal es una SPA: sin servidor, cualquier ruta devuelve `200` con
`index.html` y `/sitemap.xml` sería HTML, no XML. Por eso:

1. En hosting estático (S3/CloudFront, Netlify, Vercel) `dist/sitemap.xml` y
   `dist/robots.txt` se sirven como archivos reales **si** el rewrite
   «todo a index.html» los excluye. Si el rewrite no los excluye, hay que
   añadir la excepción en el hosting; no se puede resolver desde el cliente.
2. Mientras no exista esa excepción, el índice navegable equivalente es
   `/mapa-del-sitio` (HTML), enlazado desde el catálogo.
3. Las vistas que la SPA no puede marcar con un estado HTTP real llevan
   `noindex,follow`: la ficha de sede inexistente, listados vacíos o filtrados,
   la ruta `*` (`NotFoundPage`) y las páginas de pago. `usePageMeta` escribe
   siempre `index,follow` o `noindex,follow`, sin heredar un `noindex` previo.

## 6. Pruebas

- `test/api/geo.test.ts`: contrato paginado, normalización, facetas acotadas.
- `test/api/myPendingBooking.test.ts`: sede, estado, tarjeta, topes y errores.
- `test/pages/VenueDetailPage.test.tsx`: ficha, descargas y enlace de pago sin
  datos privados.
- `test/lib/sitemap.test.ts`, `test/lib/seo.test.tsx`,
  `test/pages/NotFoundPage.test.tsx`: XML del catálogo real, `robots` y
  `noindex` del fallback SPA.
