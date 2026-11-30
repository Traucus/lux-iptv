#!/usr/bin/env bash
# CI local (Linux). Verifica un commit en una copia limpia, no el árbol de trabajo.
# Uso: bash scripts/ci-local.sh [ref]   (por defecto HEAD)
# No cubre Windows ni el build de la app: eso llega con C03.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
SHA="$(git -C "$ROOT" rev-parse --verify "${1:-HEAD}^{commit}")"

# Dentro de un hook git exporta GIT_DIR y similares; romperían el clon.
# shellcheck disable=SC2046
unset $(git rev-parse --local-env-vars)

LOG_DIR="$ROOT/.ci-logs"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/$(date +%Y%m%dT%H%M%S)-${SHA:0:12}.log"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/lux-ci.XXXXXX")"

# Borra únicamente la carpeta temporal que este script acaba de crear.
cleanup() {
  case "$WORK" in
    */lux-ci.??????) rm -rf -- "$WORK" ;;
  esac
}
trap cleanup EXIT

step() {
  echo
  echo "== $* =="
  "$@"
}

run_checks() {
  echo "commit: $SHA"
  echo "fecha:  $(date -Iseconds)"
  echo "node:   $(node -v)"
  echo "npm:    $(npm -v)"
  step git clone --quiet --no-checkout "$ROOT" "$WORK/repo"
  cd "$WORK/repo"
  step git checkout --quiet --detach "$SHA"
  step npm ci --no-audit --no-fund
  step npm run typecheck
  step npm run lint
  step npm run test:coverage
}

set +e
(
  set -e
  run_checks
) 2>&1 | tee "$LOG"
status=${PIPESTATUS[0]}
set -e

if [[ "$status" -eq 0 ]]; then
  echo "ci-local: VERDE $SHA" | tee -a "$LOG"
else
  echo "ci-local: ROJO $SHA (código $status)" | tee -a "$LOG"
fi
echo "registro: $LOG"
exit "$status"
