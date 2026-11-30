# ADR 0001 — Cliente HTTP único con Axios

- **Estado:** aceptado
- **Fecha:** 29 de noviembre de 2026
- **Tareas:** CU-17tj301jncr, CU-17tj301jncx
- **Contexto:** el front hacía las peticiones con `fetch` repartido entre pantallas. Cada
  llamada repetía cabeceras, CSRF, refresh y traducción de errores.

## Decisión

Todas las peticiones del portal pasan por una sola instancia de Axios en
`src/api/client.ts`:

```ts
export const http = axios.create({
  baseURL: API_BASE,        // VITE_API_BASE_URL o /api/v1
  timeout: 30_000,
  withCredentials: true,    // cookies httpOnly de refresh y CSRF
  headers: { Accept: 'application/json' },
});
```

Las pantallas no usan `fetch` ni crean otra instancia de Axios: importan las
funciones del cliente (`request`, `login`, `fetchMe`, `fetchSpaces`, …).

## Cabeceras de cada petición

| Cabecera | Cuándo | Origen |
|---|---|---|
| `Accept: application/json` | Siempre | Interceptor de petición |
| `Authorization: Bearer <accessToken>` | Sesión iniciada, salvo login/refresh | Memoria del cliente; nunca en `localStorage` |
| `Content-Type: application/json` | Peticiones con cuerpo | Interceptor, si la pantalla no lo declara |
| `X-CSRF-Token` | POST, PUT, PATCH y DELETE | Cookie `reservas_csrf` (doble envío) |
| `Cookie` (refresh httpOnly) | Siempre | `withCredentials: true`; el JS no la lee |

Login, registro, recuperación, verificación, callback y refresh no envían un
access token viejo: son las únicas rutas excluidas del interceptor de sesión.

## Errores

El interceptor de respuesta convierte cualquier fallo en `ApiError` con el
`ProblemDetails` de la API (`status`, `code`, `message`, `details`, `trace_id`):

- **401:** se renueva la sesión una sola vez con `POST /auth/refresh` (promesa
  única para evitar tormentas de refresh) y se repite la petición original. Si
  el refresh falla, se limpia la sesión y la pantalla recibe el 401.
- **403 `CSRF_TOKEN_INVALID`:** se pide un CSRF nuevo y se repite una vez.
- **403, 422 y 500:** llegan a la pantalla como `ApiError`, con mensaje usable;
  nunca se muestra el cuerpo crudo. El 403 no se trata como 500.
- **Red o timeout:** `ApiError` con `status: 0`, `NETWORK_ERROR` o `TIMEOUT`.
- **React Query:** `shouldRetry` no reintenta 4xx; solo red y 5xx una vez.

## Consecuencias

- Una cabecera nueva se cambia en el interceptor y aplica a todo el portal.
- El token vive en memoria; recargar la página restaura la sesión con la cookie
  httpOnly, no con un token persistido.
- La API sigue siendo la autoridad: el cliente normaliza el 403, no lo evita.
- El spike queda cerrado; la implementación vive en el mismo commit/PR que esta
  decisión.
