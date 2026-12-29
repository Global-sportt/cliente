# Despliegue seguro del portal en DEV

Este flujo sustituye el despliegue anterior del portal por uno reversible y
bloqueado por el contrato de caja. No modifica el manifiesto de recuperación de
la API, no instala ni invoca hooks y no publica imágenes en GHCR.

## Contrato mínimo con la API

Al construir la imagen Docker de `site` para DEV, el workflow añade el label:

```text
org.global-sportt.shift-contract=cash-v1
```

El label se añade mediante un override temporal de Compose (`build.labels`) y
**solo** después de que pase el gate funcional `npm run test:shift-contract`.
Ese gate ejecuta código real del portal para comprobar las garantías de caja del
PR #38:

- versionado (`openingVersion` al cerrar, reasignar y retirar);
- conteo exacto (importes fuera de `Number.MAX_SAFE_INTEGER` y ausencia de ceros
  inventados);
- idempotencia de retiros pendientes por clave;
- reapertura con `closeId` y fondo verificado histórico.

No es una comprobación por `grep`: las pruebas del gate
(`scripts/deploy/checks/shiftContract.gate.test.ts`) llaman a las funciones y
módulos reales y verifican la petición HTTP y el almacenamiento resultantes.

## Dependencia y orden de merge

El PR #38 (`fix/caja-contrato-recuperacion`) sigue abierto; `develop` todavía no
incluye ese contrato y el gate falla a propósito sobre `develop`.

Orden recomendado:

1. Integrar el PR #38 en `develop`.
2. Integrar este PR en `develop` (actualizando antes con `develop`).

Si este PR se integra antes que el #38, `deploy-dev` fallará en el paso
`Verificar contrato de caja del portal` antes de conectar por SSH, construir la
imagen o cambiar `site`; no deja el portal a medias. El gate también se puede
ejecutar en local con `npm run test:shift-contract`.

## Flujo del workflow

1. En el runner: `npm ci`, `npm run test:shift-contract`, `npm run build` y
   neutralización del HTML con `<meta name="deploy-sha" content="$GITHUB_SHA">`.
2. Se copian el `dist` empaquetado y `scripts/deploy/deploy-dev-site.sh` al
   host usando los secrets existentes.
3. Una única sesión SSH ejecuta `deploy-dev-site.sh`. Dentro de
   `$DEPLOY_PATH` toma el lock compartido antes de mutar estado:

   ```bash
   cd "$DEPLOY_PATH"
   exec 9>>.deploy-dev.lock
   flock -w 900 9
   ```

   El descriptor permanece abierto durante despliegue, comprobación de salud y
   reversión.
4. El script valida que haya un único `site` activo, captura su imagen anterior
   y crea su marcador exclusivo
   `.deploy-portal-site-<run-id>-<attempt>`. Nunca borra marcadores
   `.deploy-rollback-*` ni archivos de otros flujos.
5. Extrae el nuevo `dist` en un directorio temporal exclusivo, comprueba el
   `deploy-sha` exacto y guarda el `dist` activo en `web.dist.prev`.
6. Construye una imagen candidata con etiqueta local única (sin pisar la
   etiqueta activa) usando un override temporal:

   ```yaml
   services:
     site:
       image: portal-dev-site:deploy-<run-id>
       build:
         labels:
           org.global-sportt.shift-contract: "cash-v1"
   ```

   Verifica que la imagen resultante tenga el ID `sha256` completo y el label
   `cash-v1`. Si falla el build o el label, restaura `web/dist` y termina sin
   tocar `site`.
7. Recrea **solo** `site` con
   `--no-build --no-deps --pull never --force-recreate site`; no levanta ni
   toca `node` ni `db`.
8. Comprueba salud: un único contenedor `site`, su imagen exacta igual al ID
   nuevo, estado `running`/`healthy` si hay healthcheck, y que el HTML público
   contenga exactamente el `deploy-sha` del commit.
9. Solo tras pasar la salud conserva la imagen anterior en
   `<imagen-site>:previous`, actualiza la etiqueta canónica de `site` a la nueva
   imagen y verifica que apunte a ese ID. Retira su marcador, el temporal y el
   paquete copiado.
10. Si falla el cambio de contenedor, la salud o la verificación del
    `deploy-sha`, ejecuta la reversión dentro de la misma sesión SSH y bajo el
    mismo lock: restaura `web.dist.prev` en `web/dist`, recrea `site` con la
    imagen anterior exacta y `--no-deps`, restaura la etiqueta canónica si ya se
    había movido y comprueba la salud con el `deploy-sha` anterior (o
    `id="root"` si el dist anterior no tenía marca). La comprobación HTTP solo
    acepta la respuesta si `curl` termina con éxito, de modo que un timeout
    incremental no da por válido HTML parcial. Las señales `TERM`, `HUP` o `INT`
    terminan con código distinto de cero y activan la misma reversión; durante
    `cleanup` esas señales se ignoran para no interrumpirla. La intención del
    cambio de `dist` y de la etiqueta canónica se registra antes de mutar para
    cubrir cualquier interrupción entre movimientos o tags; nunca se retira
    `web/dist` si no existe el respaldo `web.dist.prev/index.html`. Si la propia
    reversión no queda sana, conserva su marcador exclusivo con los IDs y ruta
    relativa para diagnóstico; nunca borra marcadores ajenos.

## Configuración

- Usa únicamente los secrets ya existentes: `DEPLOY_HOST`, `DEPLOY_USER`,
  `DEPLOY_PATH`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_WAKE_URL` y
  `DEPLOY_SITE_URL`. No hay secrets nuevos, GHCR ni hook.
- El host necesita Docker Compose con soporte de `--pull never` y `--no-deps`,
  además de `python3` para leer la configuración de Compose.
- `DEPLOY_READINESS_ATTEMPTS`, `DEPLOY_READINESS_INTERVAL` y
  `DEPLOY_HTTP_TIMEOUT` permiten ajustar los reintentos y el timeout en segundos
  de la comprobación HTTP de salud (por defecto 20 intentos cada 5 s y 10 s de
  timeout); no son secretos.
- Los nombres de host, ruta y URL reales no se documentan ni se imprimen.

## Reversión manual

La reversión automática cubre fallos dentro de la sesión SSH, incluidas las
señales `TERM`, `HUP` e `INT`. Si el proceso se interrumpe de forma abrupta o la
propia reversión falla, puede quedar el marcador
`.deploy-portal-site-<run-id>-<attempt>` en `$DEPLOY_PATH` con los IDs
`old_image`, `new_image` y `old_sha`. Para intervenir manualmente, sin tocar el
manifiesto de la API, toma primero el lock compartido y mantenlo abierto (fd 9)
durante todo el procedimiento, incluida la comprobación de salud:

```bash
cd "$DEPLOY_PATH"
exec 9>>.deploy-dev.lock
flock -w 900 9
```

1. Revisa el marcador y, si existe `web.dist.prev/index.html`, restaura el
   dist anterior con `mv` atómico (`rm -rf web/dist && mv web.dist.prev web/dist`).
   Carga los IDs del marcador para los pasos siguientes:

   ```bash
   MARKER=".deploy-portal-site-<run-id>-<attempt>"
   OLD_IMAGE=$(sed -n 's/^old_image=//p' "$MARKER")
   OLD_SHA=$(sed -n 's/^old_sha=//p' "$MARKER")
   ```

2. Resuelve la etiqueta canónica real de `site` como en
   `scripts/deploy/deploy-dev-site.sh` (`services.site.image` de
   `docker compose config --format json` o `{name}-site:latest` si no está
   definida), etiqueta `OLD_IMAGE` también con ella antes de recrear `site` y
   conserva la etiqueta de reversión:

   ```bash
   SITE_IMAGE=$(docker compose config --format json | python3 -c '
   import json
   import sys

   config = json.load(sys.stdin)
   image = ((config.get("services") or {}).get("site") or {}).get("image")
   if not isinstance(image, str) or not image.strip():
       name = config.get("name") or ""
       if not name:
           sys.exit(1)
       image = f"{name}-site:latest"
   print(image.strip())
   ')
   docker tag "$OLD_IMAGE" "$SITE_IMAGE"
   docker tag "$OLD_IMAGE" portal-dev-site:rollback-manual
   cat > .portal-compose-rollback.yml <<'YAML'
   services:
     site:
       image: portal-dev-site:rollback-manual
   YAML
   docker compose -f docker-compose.yml -f .portal-compose-rollback.yml up -d \
     --no-build --no-deps --pull never --force-recreate site
   rm -f .portal-compose-rollback.yml
   ```

3. Sin cerrar el descriptor del lock (fd 9), comprueba que el contenedor `site`
   usa `OLD_IMAGE`, que `docker image inspect -f '{{.Id}}' "$SITE_IMAGE"`
   coincide con `$OLD_IMAGE` y que el HTML público contiene el `deploy-sha`
   esperado (`$OLD_SHA`). Después se puede cerrar la shell para liberar el lock.
   No borrar `.shift-recovery-pair`, `.deploy-rollback-*` ni otros marcadores
   ajenos.

## Pruebas automatizadas

- `test/deploy/deployDevSite.test.ts` (incluida en `npm test`): despliegue
  correcto con label, fallo de build, label ausente/incorrecto, fallo al
  cambiar `site`, fallo de salud/`deploy-sha`, fallo de reversión con marcador
  conservado, conflicto de marcador existente, marcadores ajenos intactos,
  espera real del lock sin mutar nada antes de liberarse, señales
  `TERM`/`HUP`/`INT` durante el despliegue con reversión, protección de la
  reversión frente a señales, fallo de `mv` en ambos movimientos del `dist` y
  comprobación HTTP con `curl` real contra un servidor local efímero (200
  válido, 401/403 con la misma marca HTML, fallo de conexión y timeout con HTML
  parcial).
- `test/deploy/deployWorkflow.test.ts`: orden y bloqueo efectivo del gate
  (fallo sin `continue-on-error` impide build y SSH, con control positivo) y
  transporte de argumentos por SSH con URL que contiene `&` y espacios.
- `npm run test:shift-contract`: gate funcional del PR #38; falla en `develop`
  (4/4 pruebas) y pasa cuando se superponen los archivos del gate sobre una
  copia temporal de la rama `fix/caja-contrato-recuperacion` (4/4), sin
  modificarla.
