# Panel del propietario: 4 vistas implementadas

Fecha: 5 de diciembre de 2026 · Repo: `cliente` (front) · API auditada: `Global-sportt/api` `origin/develop` @ `eedf1e4`.
No se modificó nada en la API.

## 1. Resumen

| Vista | Ruta | Estado | Fuente de datos |
| --- | --- | --- | --- |
| Dashboard del propietario | `/panel` | Implementada | API para reservas, ingresos y sedes; **mock** para promociones, códigos y feed |
| Noticias | `/panel/noticias` | Implementada | **Mock local** (la API no tiene el módulo) |
| Promociones | `/panel/promociones` | Implementada | **Mock local** (la API no tiene el módulo) |
| Códigos promocionales | `/panel/codigos` | Implementada | **Mock local** (la API no tiene el módulo) |

Las cuatro vistas están en el menú lateral y respetan el layout del panel. Además, `/panel/establecimientos` lista todas las sedes y es el destino real de «Ver todos» del inicio.

## 2. Qué se implementó

### 2.1 Dashboard (`/panel`)

- KPI **Reservas este mes**: suma de todas las sedes + variación vs. mes anterior.
- KPI **Ingresos este mes**: solo estados liquidados (confirmada, en cancha, completada, no asistió), agrupado por moneda.
- KPI **Promociones activas** y **Códigos creados**: cuentan el contenido mock del dueño; llevan chip «Demo».
- **Mis establecimientos**: una tarjeta por sede con canchas y reservas del mes.
- **Acciones rápidas**: enlazan a Noticias, Promociones, Códigos y Reportes.
- **Actividad reciente**: reservas creadas y canceladas de todas las sedes.
- **Noticias / Promociones**: pestañas con la última publicación mock y acceso a «Ver todas».
- Reglas: si una sede falla no se publica un total parcial; monedas distintas no se suman; sin mes anterior no se inventa tendencia.

### 2.2 Noticias (`/panel/noticias`)

- Formulario: imagen, título (con contador 0/100), categoría, contenido y fecha de vigencia.
- Listado con filtros Todas / Activas / Inactivas, miniatura, categoría, estado y vigencia.
- Detalle en diálogo: contenido, vigencia, actualizar fecha, reactivar/desactivar y editar.
- Validación por campo con `aria-invalid` y `aria-describedby`.

### 2.3 Promociones (`/panel/promociones`)

- Formulario: imagen, título, categoría, descripción, fecha de inicio y fin.
- Listado con filtros, rango de vigencia y las mismas acciones que Noticias.
- El detalle permite actualizar la fecha de fin (con validación contra el inicio) y activar/desactivar.

### 2.4 Códigos promocionales (`/panel/codigos`)

- Tipo de descuento: porcentaje o valor fijo (en pesos; se guarda en unidades menores).
- Código manual o generado; validación de formato y unicidad por sede.
- Fecha de vencimiento y número máximo de reclamos.
- Asociación: una promoción, un cliente específico o sin asociación.
- «Un solo reclamo por usuario» queda fijo y visible (ver decisiones).
- Panel de reglas y listado de códigos con descuento, asociación, vigencia, reclamos (`x / máximo`) y estado (Activo/Vencido/Agotado/Inactivo).
- Copiar código y activar/desactivar desde la fila.

### 2.5 Ajustes tras la auditoría visual

- KPI en una sola fila: icono a la izquierda, valor y tendencia; «Ver detalle» solo en promociones y códigos, como el mockup.
- Tarjetas de sede con portada de cancha nocturna (dos variantes de color), ciudad con pin y «Ver todos» en el encabezado.
- Actividad reciente en una línea, con la sede como texto secundario y sin divisores.
- Encabezado «Bienvenido, Propietario» (o «Equipo» para staff) y el subtítulo del mockup.
- Menú lateral a 260 px para que «Códigos Promocionales» no se parta en dos líneas.
- Nueva página `/panel/establecimientos` para que «Ver todos» tenga destino real.

## 3. Qué está mockeado (y por qué)

El contenido del panel ya no vive en `localStorage`: noticias, promociones y
códigos se leen y escriben contra la API (`src/api/news.ts`,
`src/api/discounts.ts`), con la sede activa como ámbito. `src/mocks/ownerContentStore.ts`
quedó solo como semilla de demo sin consumidores en las pantallas.

| Mock | Detalle | Qué haría falta |
| --- | --- | --- |
| Ciudad | Fija en `Barranquilla` (`MOCK_CITY`) | `establishment.city` + ciudad del jugador |
| Clientes | Tres clientes demo para el código atado | `GET /establishments/:id/customers` real |
| Entrega del código | Se marca `deliveredAt`, pero **no se envía correo ni push** | `MailerService` + proveedor push |
| Reglas de canje | Las valida la API; el cliente solo muestra el 4xx | Nada: la API es la autoridad |
| Imágenes | Se reducen en el navegador y se guardan como data URL | Subida a S3/presigned o URL externa |
| KPIs de promociones/códigos | Se cuentan del listado real de la sede | Nada: `GET /establishments/:id/{promotions,discount-codes}` |

Los borradores de contenido (promoción, código, noticia) viven en memoria y
pertenecen a la sede donde se escribieron: al cambiar de sede se descartan, y
una respuesta tardía de la sede anterior invalida su listado sin tocar el
borrador de la nueva.

## 4. Reglas del código: dónde deben vivir

Las reglas ya están implementadas en el mock para validar la UX, pero **la API es la única autoridad**:

1. `expiresAt < hoy` → rechazo con 409/410 y estado `expired`.
2. `reclamos >= maxRedemptions` → 409 `PROMO_CODE_EXHAUSTED`.
3. Un reclamo por usuario → `@@unique([promoCodeId, userId])` en `PromoCodeRedemption` y canje en transacción con bloqueo del código.
4. Código atado a un cliente → solo ese `userId` puede reclamarlo; 403 para el resto, sin revelar que existe.
5. Código atado a un cliente → no aparece en listados públicos.
6. El canje debe ser idempotente por usuario para tolerar reintentos.

## 5. Brechas de API (verificadas en `origin/develop`)

### 5.1 Ciudad

- `Establishment` tiene `address String?` (texto libre), **no** `city`, `department` ni `countryCode`.
- `GET /establishments/:id` no expone `address`; el perfil público sí, pero como texto.
- Sin un campo estructurado no se puede recomendar por ciudad de forma confiable; el backfill desde `address` no es automático.

### 5.2 Noticias, promociones y códigos

- No hay tablas, controladores, DTOs ni permisos (`news:*`, `promotion:*`, `promo-code:*`).
- No hay módulo de subida de imágenes (el mockup pide JPG/PNG ≤ 2 MB).

### 5.3 Notificaciones

- **Correo:** real (`MailerService`).
- **Push:** no hay proveedor. El recordatorio de cobro solo escribe el evento `booking_payment_reminder_push` en el log para un conector móvil.
- Entregar el código al cliente por push exige FCM/APNs o una tabla outbox con worker.

### 5.4 Ciudad del jugador

No está definida. Opciones: campo `city` en el perfil (declarado), derivarla de la última reserva o geolocalización en la app. Sin eso, «usuarios de la ciudad» no es calculable.

### 5.5 Otros huecos

- `GET /admin/dashboard` es **solo plataforma**: un dueño recibe 403. El tablero suma sede por sede en el front.
- No hay endpoint de auditoría; la actividad se deriva de reservas.
- No hay creación de sede self-serve: `POST /admin/establishments` es plataforma.
- No hay feed público del jugador (web o app) para mostrar noticias/promociones por ciudad.

## 6. Contrato propuesto para la API

### 6.1 Sede

```
Establishment.city          String?
Establishment.department    String?
Establishment.countryCode   String  @default("CO")
Establishment.coverImageUrl String?
```

Exponer `city` en `/me/establishments`, `/establishments/:id` y el perfil público.

### 6.2 Noticias

```
POST   /establishments/:id/news            news:create
GET    /establishments/:id/news            news:read
PATCH  /establishments/:id/news/:newsId    news:update
DELETE /establishments/:id/news/:newsId    news:delete
GET    /public/news?city=...&limit=20      público
```

Campos: `title`, `body`, `imageUrl`, `category`, `startsAt`, `endsAt`, `status`.

### 6.3 Promociones

```
POST   /establishments/:id/promotions
GET    /establishments/:id/promotions?status=
PATCH  /establishments/:id/promotions/:promotionId
DELETE /establishments/:id/promotions/:promotionId
GET    /public/promotions?city=...&activeOn=YYYY-MM-DD
```

Campos: `title`, `description`, `imageUrl`, `category`, `discountType`, `discountValue`, `startsAt`, `endsAt`, `status`.

### 6.4 Códigos

```
POST   /establishments/:id/promo-codes                 promo-code:create
GET    /establishments/:id/promo-codes?status=         promo-code:read
POST   /establishments/:id/promo-codes/:codeId/deliver promo-code:deliver
POST   /public/promo-codes/:code/redeem                jugador autenticado
GET    /me/promo-codes                                 jugador autenticado
```

Campos: `code` (único por sede), `discountType`, `discountValue`, `expiresAt`, `maxRedemptions`, `onePerUser`, `promotionId?`, `clientUserId?`, `status`.

### 6.5 Recomendación por ciudad

- `GET /public/feed?city=...` con noticias y promociones activas de sedes de esa ciudad.
- Orden: activas hoy → vencen antes → más recientes. Nunca códigos.
- Sin ciudad del jugador no se recomienda nada por ciudad (no se adivina).

## 7. Decisiones de diseño (para evaluar)

1. **«Un solo reclamo por usuario»** quedó fijo (checkbox marcado y de solo lectura). El mockup lo muestra interactivo, pero el requisito dice que no se puede reclamar dos veces; si debe ser opcional, se cambia a configurable.
2. **Editor de contenido**: el mockup muestra barra de formato (negrita, listas, enlaces); implementé un `textarea` de texto plano para no guardar HTML sin saneador. Si quieres formato enriquecido, lo agrego con sanitización.
3. **Listado de códigos** debajo del formulario: el mockup solo muestra el formulario, pero sin listado no se ven cupos, vencimientos ni reclamos.
4. **Datos de demostración**: las tres páginas llevan chip «Demo»; el inicio usa una nota discreta bajo los KPI.
5. **Encabezado**: el inicio muestra «Bienvenido, Propietario» (o «Equipo» para staff), como el mockup. Las demás páginas conservan el saludo y añaden su propio título; unificar el encabezado por ruta obliga a tocar todas las páginas.
6. **Portada de sede**: sin foto en la API, la tarjeta usa una cancha dibujada en CSS con dos variantes. La ciudad («Barranquilla») es de demostración.
7. **«Agregar establecimiento»** sigue deshabilitado (creación solo de plataforma).
8. **«Ver todos»** del dashboard enlaza a `/panel/establecimientos`; el de actividad, a Reservas; el del feed, a Noticias o Promociones según la pestaña.
9. **Menú lateral**: se agregó «Mis Establecimientos» y las tres secciones nuevas, pero el panel conserva Reservas, Notificaciones, Créditos, Calendario y Mis Canchas, que no están en el mockup. Quitarlos ocultaría funciones que ya existen.
10. **Datos de demostración**: promociones, códigos y novedades salen del store local; el inicio lo advierte con una nota discreta bajo los KPI.

## 8. Verificación

- `npm run typecheck` ✅
- `npm test` ✅ 49 archivos, 218 pruebas (incluye reglas de canje, validaciones y render de las tres pantallas nuevas)
- `npm run build` ✅ (solo el warning esperado de chunk > 500 kB)
- Sin API local con datos no hubo smoke autenticado contra la API real; el contenido nuevo se probó con el store mock y pruebas de render.
- Smoke en navegador a 1600 px contra una API simulada: KPI, sedes, actividad y feed se renderizan sin errores; la revisión visual corrigió el ancho del menú, el encabezado, las portadas y la alineación de los KPI.

## 9. Siguiente paso

1. Cerrar el contrato de §6 y decidir la fuente de la ciudad del jugador.
2. Implementar en la API: `city`, noticias, promociones, códigos con canjes transaccionales y entrega por correo; push cuando exista proveedor.
3. Reemplazar `ownerContentStore` por los módulos HTTP (la firma de `useOwnerContent` ya está separada para ese cambio).
4. Construir el feed público del jugador cuando exista la superficie (web/app).

## 10. Actualización: promociones y códigos contra la API

Fecha: 13 de diciembre de 2026 · rama `feature/cu-reservas`.

`/panel/promociones` y `/panel/codigos` dejaron de usar `ownerContentStore` y
consumen `src/modules/discounts` de `api-cu-reservas`:

| Vista | Endpoints | Permiso |
| --- | --- | --- |
| Promociones | `GET/POST /establishments/:id/promotions`, `PATCH .../:promotionId` | `price:read`, `price:manage` |
| Códigos | `GET/POST /establishments/:id/discount-codes`, `POST .../:id/deactivate` | `price:read`, `price:manage` |

- El código de descuento es opcional al crear y editar; solo se ofrecen los que
  no usa otra promoción. El detalle funciona sin códigos.
- La vigencia se escribe como fecha local de la sede y se envía como instante
  ISO (`dayStartIso`/`dayEndIso`), igual que espera el DTO.
- Los errores de la API se mapean al campo (`VALIDATION_ERROR`,
  `PROMOTION_NAME_EXISTS`, `DISCOUNT_CODE_EXISTS`) y el formulario conserva lo
  escrito para corregir sin reescribirlo.
- Noticias y los KPI de promociones/códigos del inicio leen la API:
  `GET /news`, `/promotions` y `/discount-codes` por sede (ver §11); ya no
  quedan datos de demostración en esas superficies.

Brechas de contrato que quedan del lado de la API: no hay valor fijo ni cupo
máximo de reclamos (el código es de un solo uso), no hay asociación a un
cliente, no hay borrado de promociones y la imagen/categoría de la promoción no
existe en el modelo.

## 11. Actualización: el inicio ya no inventa cifras

Fecha: 13 de diciembre de 2026 · rama `feature/cu-comercial` (integración).

- «Promociones activas» y «Códigos creados» se calculan con
  `GET /establishments/:id/promotions` y `.../discount-codes` de cada sede.
  Una promoción cuenta como activa solo si la API la marca activa y el instante
  actual cae dentro de su vigencia (el servidor no expone «vigente ahora»).
- Si la consulta falla o la membresía no tiene `price:read`, el KPI muestra
  `—`: nunca un número de demostración. La pestaña de promociones del feed usa
  la misma consulta y su estado vacío.
- «Novedades» (noticias) también se lee de la API (`src/api/news.ts`): el
  inicio ya no muestra contenido de demostración.
- La ciudad de la tarjeta de sede sale de `establishment.city`; sin ciudad la
  línea no se pinta.
- Recaudo no vuelve al panel: sigue en `/panel/:establishmentId/recaudo`, con
  el permiso `report:read` de la sede, y fuera de la navegación principal.

