#!/usr/bin/env bash
# Despliega el portal (servicio `site`) en DEV de forma reversible.
#
# Uso:
#   deploy-dev-site.sh DEPLOY_PATH SHA RUN_ID CONTRACT SITE_URL ARCHIVE
#
# - El despliegue, la comprobación de salud y la reversión ocurren en esta
#   misma sesión SSH y bajo el lock `.deploy-dev.lock` relativo a DEPLOY_PATH.
# - Solo se recrea `site` con `--no-deps`; no se toca `node`, `db` ni el
#   manifiesto de recuperación.
# - La imagen candidata se construye con el LABEL de contrato de caja indicado
#   y sin pisar la etiqueta activa; el dist y la imagen anteriores se conservan
#   para revertir exactamente si falla cualquier paso.
# - El marcador de esta ejecución es exclusivo (`.deploy-portal-site-RUN_ID`);
#   nunca se borran marcadores de otras ejecuciones o del flujo de la API.

set -euo pipefail

if [[ $# -ne 6 ]]; then
  echo "Uso: $0 DEPLOY_PATH SHA RUN_ID CONTRACT SITE_URL ARCHIVE" >&2
  exit 2
fi

destino=$1
sha=$2
run_id=$3
contract=$4
site_url=$5
archive=$6

[[ $sha =~ ^[0-9a-f]{40}$ ]] || {
  echo "::error::SHA inválido: se esperaba un commit de 40 hex." >&2
  exit 2
}
[[ $run_id =~ ^[A-Za-z0-9._-]+$ ]] || {
  echo "::error::RUN_ID inválido." >&2
  exit 2
}
[[ $contract == "cash-v1" ]] || {
  echo "::error::Contrato de caja no autorizado: solo se admite cash-v1." >&2
  exit 2
}
[[ -n $site_url ]] || {
  echo "::error::Falta la URL de salud del portal." >&2
  exit 2
}

cd "$destino"
test -f docker-compose.yml
test -d web

marker=".deploy-portal-site-$run_id"
override_build=".portal-compose-build-$run_id.yml"
override_run=".portal-compose-run-$run_id.yml"
rollback_override=".portal-compose-rollback-$run_id.yml"
stage_dir=".portal-dist-$run_id"
candidate_tag="portal-dev-site:deploy-$run_id"
rollback_tag="portal-dev-site:rollback-$run_id"

old_image=""
old_sha=""
site_image=""
previous_image_ref=""
marker_created=0
dist_swapped=0
site_changed=0
canonical_retagged=0
keep_marker=0

readiness_attempts="${DEPLOY_READINESS_ATTEMPTS:-20}"
readiness_interval="${DEPLOY_READINESS_INTERVAL:-5}"
http_timeout="${DEPLOY_HTTP_TIMEOUT:-10}"
[[ $readiness_attempts =~ ^[1-9][0-9]*$ ]] || {
  echo "::error::DEPLOY_READINESS_ATTEMPTS debe ser un entero positivo." >&2
  exit 2
}
[[ $readiness_interval =~ ^[0-9]+$ ]] || {
  echo "::error::DEPLOY_READINESS_INTERVAL debe ser un entero no negativo." >&2
  exit 2
}
if [[ ! $http_timeout =~ ^[0-9]+(\.[0-9]+)?$ ]] ||
  [[ $http_timeout =~ ^0+(\.0+)?$ ]]; then
  echo "::error::DEPLOY_HTTP_TIMEOUT debe ser un número positivo de segundos." >&2
  exit 2
fi

# Un único lock compartido con el despliegue de la API. Se mantiene abierto
# (fd 9) hasta que termina esta sesión SSH, incluida la reversión.
exec 9>>.deploy-dev.lock
if ! flock -w 900 9; then
  echo "::error::No se pudo tomar .deploy-dev.lock en 900 s." >&2
  exit 1
fi

wait_ready() {
  local expected_image=$1
  local expected_sha=$2
  local attempt ids=() container_id image running health html ok=0

  for ((attempt = 1; attempt <= readiness_attempts; attempt++)); do
    mapfile -t ids < <(docker compose ps -q site </dev/null 2>/dev/null || true)
    if [[ ${#ids[@]} -eq 1 && ${ids[0]} =~ ^[0-9a-f]{12,64}$ ]]; then
      container_id=${ids[0]}
      image=$(docker inspect -f '{{.Image}}' "$container_id" </dev/null 2>/dev/null || true)
      running=$(docker inspect -f '{{.State.Running}}' "$container_id" </dev/null 2>/dev/null || true)
      health=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$container_id" </dev/null 2>/dev/null || true)
      if [[ $image == "$expected_image" && $running == "true" && ( -z $health || $health == "healthy" ) ]]; then
        if html=$(curl -fsS -m "$http_timeout" "$site_url" </dev/null 2>/dev/null); then
          if [[ -n $expected_sha ]]; then
            if [[ $html == *"name=\"deploy-sha\" content=\"$expected_sha\""* ]]; then
              ok=1
              break
            fi
          elif [[ $html == *'id="root"'* ]]; then
            ok=1
            break
          fi
        fi
      fi
    fi
    if (( attempt < readiness_attempts )); then
      sleep "$readiness_interval"
    fi
  done

  if (( ok == 1 )); then
    return 0
  fi
  echo "::error::El portal no quedó listo con la imagen $expected_image y el deploy-sha esperado." >&2
  return 1
}

rollback() {
  local rollback_ok=0

  echo "::error::Fallo el despliegue; iniciando reversión exacta..." >&2

  if (( dist_swapped )); then
    if [[ -f web.dist.prev/index.html ]]; then
      if ! rm -rf web/dist; then
        echo "::error::No se pudo retirar web/dist antes de restaurar el respaldo." >&2
        rollback_ok=1
      elif ! mv web.dist.prev web/dist; then
        echo "::error::No se pudo restaurar web.dist.prev en web/dist." >&2
        rollback_ok=1
      fi
    elif [[ ! -f web/dist/index.html ]]; then
      echo "::error::No hay respaldo web.dist.prev ni web/dist activo que restaurar." >&2
      rollback_ok=1
    fi
  fi

  if (( site_changed )); then
    if ! docker tag "$old_image" "$rollback_tag" </dev/null; then
      echo "::error::No se pudo etiquetar la imagen anterior para revertir." >&2
      rollback_ok=1
    fi
    cat > "$rollback_override" <<YAML
services:
  site:
    image: $rollback_tag
YAML
    if ! docker compose -f docker-compose.yml -f "$rollback_override" up -d \
      --no-build --no-deps --pull never --force-recreate site </dev/null; then
      echo "::error::No se pudo recrear site con la imagen anterior." >&2
      rollback_ok=1
    fi
    if (( canonical_retagged )); then
      if ! docker tag "$old_image" "$site_image" </dev/null; then
        echo "::error::No se pudo restaurar la etiqueta canónica de site." >&2
        rollback_ok=1
      fi
    fi
    if ! wait_ready "$old_image" "$old_sha"; then
      rollback_ok=1
    fi
  fi

  return "$rollback_ok"
}

cleanup() {
  local rc=$?
  set +e
  trap - EXIT
  trap '' TERM HUP INT

  if (( rc != 0 )) && (( site_changed || dist_swapped )); then
    if ! rollback; then
      keep_marker=1
      rc=1
    fi
  fi

  rm -f "$override_build" "$override_run" "$rollback_override" 2>/dev/null
  rm -rf "$stage_dir" 2>/dev/null
  rm -f "$archive" 2>/dev/null
  if (( marker_created && ! keep_marker )); then
    rm -f "$marker" 2>/dev/null
  fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 143' TERM HUP INT

# Marcador exclusivo por ejecución: no se sobrescribe ni se borra uno ajeno.
if ! ( set -o noclobber; printf 'run_id=%s\nsha=%s\nstatus=preparando\n' "$run_id" "$sha" > "$marker" ) 2>/dev/null; then
  echo "::error::Ya existe el marcador exclusivo $marker; no se toca el portal." >&2
  exit 1
fi
marker_created=1

test -f "$archive" || {
  echo "::error::No existe el paquete $archive." >&2
  exit 1
}

# Estado actual del portal: una única instancia activa con imagen local.
mapfile -t active_sites < <(docker compose ps -q site </dev/null 2>/dev/null || true)
if [[ ${#active_sites[@]} -ne 1 || ! ${active_sites[0]} =~ ^[0-9a-f]{12,64}$ ]]; then
  echo "::error::No hay un único contenedor site activo." >&2
  exit 1
fi
active_container=${active_sites[0]}
old_image=$(docker inspect -f '{{.Image}}' "$active_container" </dev/null)
[[ $old_image =~ ^sha256:[0-9a-f]{64}$ ]] || {
  echo "::error::La imagen activa de site no tiene un ID sha256 completo." >&2
  exit 1
}
[[ $(docker inspect -f '{{.State.Running}}' "$active_container" </dev/null) == "true" ]] || {
  echo "::error::El contenedor site activo no está ejecutándose." >&2
  exit 1
}
docker image inspect "$old_image" </dev/null >/dev/null

# Etiqueta canónica que usa Compose para `site`; la candidata se construye aparte
# para no pisar la etiqueta activa antes de comprobar salud.
site_image=$(docker compose config --format json </dev/null | python3 -c '
import json, sys

try:
    config = json.load(sys.stdin)
except Exception:
    sys.exit(1)
service = (config.get("services") or {}).get("site") or {}
image = service.get("image")
if not isinstance(image, str) or not image.strip():
    name = config.get("name") or ""
    if not name:
        sys.exit(1)
    image = f"{name}-site:latest"
print(image.strip())
') || {
  echo "::error::No se pudo determinar la imagen Compose de site." >&2
  exit 1
}
if [[ "${site_image##*/}" == *:* ]]; then
  previous_image_ref="${site_image%:*}:previous"
else
  previous_image_ref="${site_image}:previous"
fi

# Recupera el árbol si una ejecución anterior murió entre los dos mv.
if [[ ! -d web/dist && -f web.dist.prev/index.html ]]; then
  mv web.dist.prev web/dist
fi
[[ -f web/dist/index.html ]] || {
  echo "::error::No existe web/dist/index.html del portal activo." >&2
  exit 1
}
old_sha=$(grep -oE 'name="deploy-sha" content="[0-9a-f]{40}"' web/dist/index.html |
  head -n1 | sed -E 's/.*content="([0-9a-f]{40})".*/\1/' || true)
printf 'run_id=%s\nsha=%s\nstatus=preparando\nold_image=%s\nold_sha=%s\n' \
  "$run_id" "$sha" "$old_image" "$old_sha" > "$marker"

# Prepara el dist nuevo en un directorio exclusivo y valida su marca antes de
# tocar el dist activo.
if [[ -e $stage_dir ]]; then
  echo "::error::Ya existe el directorio temporal exclusivo $stage_dir." >&2
  exit 1
fi
mkdir "$stage_dir"
tar -xzf "$archive" -C "$stage_dir" </dev/null
[[ -f "$stage_dir/dist/index.html" ]] || {
  echo "::error::El paquete no contiene dist/index.html." >&2
  exit 1
}
grep -Fq "name=\"deploy-sha\" content=\"$sha\"" "$stage_dir/dist/index.html" || {
  echo "::error::El dist empaquetado no tiene el deploy-sha exacto $sha." >&2
  exit 1
}

# Conserva el dist activo anterior y coloca el nuevo. La intención se marca
# antes del primer mv; la reversión solo retira web/dist si existe el respaldo.
rm -rf web.dist.prev
dist_swapped=1
mv web/dist web.dist.prev
mv "$stage_dir/dist" web/dist
rmdir "$stage_dir" 2>/dev/null || rm -rf "$stage_dir"

cat > "$override_build" <<YAML
services:
  site:
    image: $candidate_tag
    build:
      labels:
        org.global-sportt.shift-contract: "$contract"
YAML

docker compose -f docker-compose.yml -f "$override_build" build site </dev/null
new_image=$(docker image inspect -f '{{.Id}}' "$candidate_tag" </dev/null)
[[ $new_image =~ ^sha256:[0-9a-f]{64}$ ]] || {
  echo "::error::La imagen candidata de site no tiene un ID sha256 completo." >&2
  exit 1
}
label=$(docker image inspect -f '{{index .Config.Labels "org.global-sportt.shift-contract"}}' "$new_image" </dev/null)
[[ $label == "$contract" ]] || {
  echo "::error::La imagen candidata no lleva el label org.global-sportt.shift-contract=$contract." >&2
  exit 1
}

cat > "$override_run" <<YAML
services:
  site:
    image: $candidate_tag
YAML

printf 'run_id=%s\nsha=%s\nstatus=reemplazando\nold_image=%s\nnew_image=%s\nold_sha=%s\n' \
  "$run_id" "$sha" "$old_image" "$new_image" "$old_sha" > "$marker"

site_changed=1
docker compose -f docker-compose.yml -f "$override_run" up -d \
  --no-build --no-deps --pull never --force-recreate site </dev/null

# Comprueba imagen exacta del contenedor y meta deploy-sha exacto del HTML.
wait_ready "$new_image" "$sha"

# Conserva la imagen anterior bajo una etiqueta estable `...:previous` y
# actualiza la etiqueta canónica solo cuando el servicio nuevo ya está sano.
docker tag "$old_image" "$previous_image_ref" </dev/null
canonical_retagged=1
docker tag "$new_image" "$site_image" </dev/null
[[ $(docker image inspect -f '{{.Id}}' "$site_image" </dev/null) == "$new_image" ]] || {
  echo "::error::La etiqueta canónica de site no apunta a la imagen nueva." >&2
  exit 1
}

printf 'run_id=%s\nsha=%s\nstatus=ok\nold_image=%s\nnew_image=%s\nold_sha=%s\n' \
  "$run_id" "$sha" "$old_image" "$new_image" "$old_sha" > "$marker"
echo "Portal desplegado $sha ($new_image)"
