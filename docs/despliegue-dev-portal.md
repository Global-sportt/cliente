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

1. Desplegar la API con el portal actual fijado.
2. Integrar el PR #38 en `develop`.
3. Integrar este PR en `develop` (actualizando antes con `develop`).

No intercalar despliegues de API durante el cambio al portal etiquetado
`cash-v1`.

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
`$DEPLOY_PATH`. Define `SITE_URL` en la misma shell con el valor del secret
`DEPLOY_SITE_URL` (sin imprimirlo) antes de empezar. No toques el manifiesto de
la API, `.shift-recovery-pair`, `.deploy-rollback-*` ni otros marcadores ajenos.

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
con el nombre del marcador. En `preparando` o `reemplazando` exige que la
captura haya terminado: las líneas `old_image=` y `old_sha=` deben existir y
`OLD_IMAGE` no puede estar vacío. Un `old_sha=` vacío es válido y significa que
el portal anterior no tenía `deploy-sha`; no es una captura incompleta. Si
faltan campos, **no toques `web/dist`, etiquetas ni `site`**, solo diagnostica
el servicio activo y detente. En cualquier caso valida el formato y la identidad
real de `OLD_IMAGE`; si `OLD_SHA` no está vacío debe ser un commit de 40 hex
exactos. Define también el criterio único que se reutiliza para el `dist`
activo, el respaldo y la salud HTTP: con SHA exige la marca exacta; sin SHA
exige `id="root"` y ausencia total de `deploy-sha`:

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
  preparando|reemplazando)
    if ! grep -q '^old_image=' "$MARKER" ||
      ! grep -q '^old_sha=' "$MARKER" ||
      [ -z "$OLD_IMAGE" ]; then
      echo "Captura de IDs incompleta: no tocar dist, etiquetas ni site." >&2
      exit 1
    fi
    ;;
  *)
    echo "Estado de marcador no válido para reversión manual: $STATUS" >&2
    exit 1
    ;;
esac
[[ "$OLD_IMAGE" =~ ^sha256:[0-9a-f]{64}$ ]]
test "$(docker image inspect -f '{{.Id}}' "$OLD_IMAGE")" = "$OLD_IMAGE"
if [ -n "$OLD_SHA" ]; then
  [[ "$OLD_SHA" =~ ^[0-9a-f]{40}$ ]]
fi

coincide_portal() {
  local html=$1
  if [ -n "$OLD_SHA" ]; then
    [[ "$html" == *"name=\"deploy-sha\" content=\"$OLD_SHA\""* ]]
  else
    [[ "$html" == *'id="root"'* && "$html" != *'deploy-sha'* ]]
  fi
}
```

**3. Restaurar `dist` solo con respaldo del despliegue fallido.** No borres el
activo con eliminación recursiva. Usa el mismo criterio `coincide_portal` para
comprobar el activo: si `web/dist/index.html` ya coincide (marca exacta si hay
`OLD_SHA`, o `id="root"` sin `deploy-sha` si está vacío), no lo cambies; si hay
que cambiarlo, exige que `web.dist.prev/index.html` exista y cumpla el mismo
criterio, aparta el activo sin borrarlo y restáuralo si falla el segundo `mv`.
Si falta o no coincide el respaldo, no toques `dist` ni las etiquetas:

```bash
if [ ! -f web/dist/index.html ] || ! coincide_portal "$(cat web/dist/index.html)"; then
  test -f web.dist.prev/index.html
  coincide_portal "$(cat web.dist.prev/index.html)"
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

**4. Imagen y etiqueta canónica.** Ejecuta `docker compose ps -q site` sin
`mapfile` ni sustitución de procesos para no perder su código de salida. Si el
comando falla o devuelve varios IDs, la función devuelve error antes de mutar
etiquetas o contenedores. Con 0 IDs (no hay `site` activo), recrea el servicio
desde `OLD_IMAGE`; con 1 ID inspecciona su imagen, estado y salud, y solo recrea
si no está ejecutándose sano con `OLD_IMAGE`. Resuelve la etiqueta canónica real
como en `scripts/deploy/deploy-dev-site.sh` (`services.site.image` de
`docker compose config --format json` o `{name}-site:latest` si no está
definida), etiqueta `OLD_IMAGE` también con ella y conserva la etiqueta de
reversión. La recuperación va en una función llamada desde un condicional y con
`|| return 1` en cada comando crítico para que un fallo no termine la shell ni
libere el lock (fd 9) después de haber restaurado `web/dist`; ejecuta el paso 5
solo si `RECUPERACION_OK=1`:

```bash
recuperar_site() {
  local ps_output current_image current_running current_health
  local site_ids=()

  if ! ps_output=$(docker compose ps -q site); then
    echo "No se pudo listar el servicio site; no mutar." >&2
    return 1
  fi
  while IFS= read -r id; do
    if [ -n "$id" ]; then
      site_ids+=("$id")
    fi
  done <<< "$ps_output"
  if [ "${#site_ids[@]}" -gt 1 ]; then
    echo "Hay varios contenedores site; no mutar." >&2
    return 1
  fi
  RECREATE_SITE=1
  if [ "${#site_ids[@]}" -eq 1 ]; then
    [[ "${site_ids[0]}" =~ ^[0-9a-f]{12,64}$ ]] || return 1
    current_image=$(docker inspect -f '{{.Image}}' "${site_ids[0]}") || return 1
    [[ "$current_image" =~ ^sha256:[0-9a-f]{64}$ ]] || return 1
    current_running=$(docker inspect -f '{{.State.Running}}' "${site_ids[0]}") || return 1
    current_health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "${site_ids[0]}") || return 1
    if [ "$current_image" = "$OLD_IMAGE" ] &&
      [ "$current_running" = "true" ] &&
      { [ -z "$current_health" ] || [ "$current_health" = "healthy" ]; }; then
      RECREATE_SITE=0
    fi
  fi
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
') || return 1
  docker tag "$OLD_IMAGE" "$SITE_IMAGE" || return 1
  docker tag "$OLD_IMAGE" portal-dev-site:rollback-manual || return 1
  if [ "$RECREATE_SITE" -eq 1 ]; then
    cat > .portal-compose-rollback.yml <<'YAML' || return 1
services:
  site:
    image: portal-dev-site:rollback-manual
YAML
    if ! docker compose -f docker-compose.yml -f .portal-compose-rollback.yml up -d \
      --no-build --no-deps --pull never --force-recreate site; then
      rm -f .portal-compose-rollback.yml || true
      return 1
    fi
    rm -f .portal-compose-rollback.yml || return 1
  fi
}

RECUPERACION_OK=0
if recuperar_site; then
  RECUPERACION_OK=1
else
  echo "Falló la recuperación del paso 4; conserva esta shell abierta (fd 9) y no ejecutes el paso 5." >&2
fi
```

**5. Salud con el lock aún abierto.** Sin cerrar el descriptor del lock (fd 9),
ejecuta la verificación solo si `RECUPERACION_OK=1` y dentro de funciones
invocadas desde condicionales para que ningún fallo termine la shell ni libere
el lock. En cada reintento consulta `docker compose ps -q site`: un error del
comando, la ausencia temporal de contenedor o un contenedor que no esté
ejecutándose cuentan como intento fallido. Cuando haya exactamente un contenedor
válido, exige que su imagen sea `OLD_IMAGE` y que esté sano (sin healthcheck o
`healthy`); además comprueba que `docker image inspect -f '{{.Id}}' "$SITE_IMAGE"`
coincida con `$OLD_IMAGE`. La comprobación HTTP usa `curl -fsS -m
"${DEPLOY_HTTP_TIMEOUT:-10}"`: solo es válida si `curl` termina con éxito y el
HTML cumple el mismo criterio `coincide_portal`: marca exacta si `OLD_SHA` está
presente, o `id="root"` y ausencia de `deploy-sha` si está vacío. No aceptes
HTML parcial de un `curl` fallido. Si el paso 4 no terminó con éxito o la
verificación final no queda sana, muestra el diagnóstico y conserva esta shell
y el descriptor abiertos hasta completar la recuperación; solo cierra la shell
cuando la verificación haya terminado con éxito. No borrar
`.shift-recovery-pair`, `.deploy-rollback-*` ni otros marcadores ajenos:

```bash
verificar_imagen_canonica() {
  local canonical_id
  if ! canonical_id=$(docker image inspect -f '{{.Id}}' "$SITE_IMAGE" 2>/dev/null); then
    echo "No se pudo inspeccionar la imagen canónica $SITE_IMAGE." >&2
    return 1
  fi
  if [ "$canonical_id" != "$OLD_IMAGE" ]; then
    echo "La imagen canónica $SITE_IMAGE no coincide con $OLD_IMAGE." >&2
    return 1
  fi
}

verificar_salud_final() {
  local attempt ps_output site_ids=() final_id final_image running health html
  for attempt in $(seq 1 20); do
    if ps_output=$(docker compose ps -q site 2>/dev/null); then
      site_ids=()
      while IFS= read -r id; do
        if [ -n "$id" ]; then
          site_ids+=("$id")
        fi
      done <<< "$ps_output"
      if [ "${#site_ids[@]}" -eq 1 ] && [[ "${site_ids[0]}" =~ ^[0-9a-f]{12,64}$ ]]; then
        final_id=${site_ids[0]}
        if running=$(docker inspect -f '{{.State.Running}}' "$final_id" 2>/dev/null) &&
          final_image=$(docker inspect -f '{{.Image}}' "$final_id" 2>/dev/null) &&
          health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$final_id" 2>/dev/null) &&
          [ "$running" = "true" ] &&
          [ "$final_image" = "$OLD_IMAGE" ] &&
          { [ -z "$health" ] || [ "$health" = "healthy" ]; } &&
          html=$(curl -fsS -m "${DEPLOY_HTTP_TIMEOUT:-10}" "$SITE_URL") &&
          coincide_portal "$html"; then
          return 0
        fi
      fi
    fi
    if [ "$attempt" -lt 20 ]; then
      sleep 5
    fi
  done
  echo "No se pudo verificar site sano con la imagen $OLD_IMAGE; el lock sigue abierto." >&2
  return 1
}

if [ "${RECUPERACION_OK:-0}" -ne 1 ]; then
  echo "El paso 4 no terminó con éxito; no se ejecuta la verificación final. Conserva esta shell y el descriptor (fd 9) abiertos." >&2
elif ! verificar_imagen_canonica; then
  echo "Etiqueta canónica incorrecta; conserva esta shell abierta (fd 9) hasta completar la recuperación." >&2
elif ! verificar_salud_final; then
  echo "Verificación final fallida; conserva esta shell abierta (fd 9) hasta completar la recuperación." >&2
else
  echo "Verificación final correcta; puedes cerrar la shell para liberar el lock."
fi
```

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
- `test/deploy/deployWorkflow.test.ts`: ejecuta el `run` real del gate con un
  `npm` doble temporal (valida argumentos y que se invocó) y alimenta la
  simulación con su resultado real, tanto en error como en éxito; deriva del
  workflow todos los pasos con `ssh`, `scp` o `deploy-dev-site.sh` y comprueba
  que ninguno se ejecuta si falla el gate, incluidos pasos SSH inyectados antes
  del gate o con `always()` después; también valida el transporte de argumentos
  por SSH con URL que contiene `&`, espacios y comillas.
- `test/deploy/despliegueRunbook.test.ts`: ejecuta con dobles los pasos 4 y 5
  del runbook; comprueba que un fallo de recuperación conserva la shell y el
  lock (fd 9 y exclusión con `flock`), que la verificación final se omite si el
  paso 4 falló, que reintenta ante errores transitorios de `docker compose ps`,
  ausencia de `site`, contenedor no sano o imagen incorrecta, y que los casos
  HTTP negativos (401/403, error de red, timeout con HTML parcial y SHA
  incorrecto) fallan con `curl` real o doble sin mostrar éxito ni liberar el
  lock.
- `npm run test:shift-contract`: gate funcional del PR #38; falla en `develop`
  (4/4 pruebas) y pasa cuando se superponen los archivos del gate sobre una
  copia temporal de la rama `fix/caja-contrato-recuperacion` (4/4), sin
  modificarla.
