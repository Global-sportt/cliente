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
señales `TERM`, `HUP` e `INT`. Si el proceso se interrumpe o la propia reversión
falla, puede quedar el marcador `.deploy-portal-site-<run-id>-<attempt>` en
`$DEPLOY_PATH`. No toques el manifiesto de la API, `.shift-recovery-pair`,
`.deploy-rollback-*` ni otros marcadores ajenos.

**1. Lock con fallo cerrado.** Ejecuta el procedimiento en una misma shell y
detente si el lock no se obtiene; no ejecutes los pasos siguientes en ese caso.
Mantén el descriptor `9` abierto hasta terminar la comprobación de salud:

```bash
set -euo pipefail
cd "$DEPLOY_PATH"
exec 9>>.deploy-dev.lock
if ! flock -w 900 9; then
  echo "No se pudo tomar .deploy-dev.lock; no hacer cambios." >&2
  exit 1
fi
```

**2. Validar marcador e IDs antes de mutar nada.** El `run_id` debe coincidir
con el nombre del marcador. Si `status=preparando` y faltan `old_image` u
`old_sha`, fue una interrupción antes de tener IDs: **no toques `web/dist`,
etiquetas ni `site`**, solo diagnostica el servicio activo y detente. En
cualquier caso valida el formato y la identidad real de `OLD_IMAGE`:

```bash
MARKER=".deploy-portal-site-<run-id>-<attempt>"
test -f "$MARKER"
RUN_ID=$(sed -n 's/^run_id=//p' "$MARKER")
STATUS=$(sed -n 's/^status=//p' "$MARKER")
OLD_IMAGE=$(sed -n 's/^old_image=//p' "$MARKER")
OLD_SHA=$(sed -n 's/^old_sha=//p' "$MARKER")
test -n "$RUN_ID"
test "$(basename "$MARKER")" = ".deploy-portal-site-$RUN_ID"
case "$STATUS" in
  preparando)
    if [ -z "$OLD_IMAGE" ] || [ -z "$OLD_SHA" ]; then
      echo "Interrupción antes de tener IDs: no tocar dist, etiquetas ni site." >&2
      exit 1
    fi
    ;;
  reemplazando) ;;
  *)
    echo "Estado de marcador no válido para reversión manual: $STATUS" >&2
    exit 1
    ;;
esac
[[ "$OLD_IMAGE" =~ ^sha256:[0-9a-f]{64}$ ]]
[[ "$OLD_SHA" =~ ^[0-9a-f]{40}$ ]]
test "$(docker image inspect -f '{{.Id}}' "$OLD_IMAGE")" = "$OLD_IMAGE"
```

**3. Restaurar `dist` solo con respaldo del despliegue fallido.** No borres el
activo con eliminación recursiva. Si `web/dist` ya contiene `OLD_SHA`, no lo
cambies; si hay que cambiarlo, exige que `web.dist.prev/index.html` contenga
exactamente `OLD_SHA`, aparta el activo sin borrarlo y restáuralo si falla el
segundo `mv`. Si falta o no coincide el respaldo, no toques `dist` ni las
etiquetas:

```bash
if ! grep -Fq "name=\"deploy-sha\" content=\"$OLD_SHA\"" web/dist/index.html 2>/dev/null; then
  test -f web.dist.prev/index.html
  grep -Fq "name=\"deploy-sha\" content=\"$OLD_SHA\"" web.dist.prev/index.html
  ACTIVE_SAVE=""
  if [ -e web/dist ]; then
    ACTIVE_SAVE="web.dist.active-manual-$(date -u +%Y%m%dT%H%M%SZ)"
    test ! -e "$ACTIVE_SAVE"
    mv web/dist "$ACTIVE_SAVE"
  fi
  if ! mv web.dist.prev web/dist; then
    if [ -n "$ACTIVE_SAVE" ]; then
      mv "$ACTIVE_SAVE" web/dist
    fi
    exit 1
  fi
fi
```

**4. Imagen y etiqueta canónica.** Exige un único contenedor `site` y valida su
imagen actual; resuelve la etiqueta canónica real como en
`scripts/deploy/deploy-dev-site.sh` (`services.site.image` de
`docker compose config --format json` o `{name}-site:latest` si no está
definida), etiqueta `OLD_IMAGE` también con ella y conserva la etiqueta de
reversión. Solo recrea `site` si el contenedor activo no usa ya `OLD_IMAGE`:

```bash
mapfile -t SITE_IDS < <(docker compose ps -q site)
[ "${#SITE_IDS[@]}" -eq 1 ]
CURRENT_IMAGE=$(docker inspect -f '{{.Image}}' "${SITE_IDS[0]}")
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
if [ "$CURRENT_IMAGE" != "$OLD_IMAGE" ]; then
  cat > .portal-compose-rollback.yml <<'YAML'
services:
  site:
    image: portal-dev-site:rollback-manual
YAML
  docker compose -f docker-compose.yml -f .portal-compose-rollback.yml up -d \
    --no-build --no-deps --pull never --force-recreate site
  rm -f .portal-compose-rollback.yml
fi
```

**5. Salud con el lock aún abierto.** Sin cerrar el descriptor del lock (fd 9),
comprueba que el único contenedor `site` usa `OLD_IMAGE`, que
`docker image inspect -f '{{.Id}}' "$SITE_IMAGE"` coincide con `$OLD_IMAGE` y
que el HTML público contiene exactamente el `deploy-sha` esperado (`$OLD_SHA`).
Después se puede cerrar la shell para liberar el lock. No borrar
`.shift-recovery-pair`, `.deploy-rollback-*` ni otros marcadores ajenos.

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
