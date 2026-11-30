#!/usr/bin/env bash
# CI local de Windows, lanzado desde WSL. Copia el código a una carpeta nueva
# dentro de Windows y ahí corre scripts/ci-windows.ps1. No instala la app.
# Uso: bash scripts/ci-windows.sh [ref]       verifica un commit (por defecto HEAD)
#      bash scripts/ci-windows.sh --worktree  árbol de trabajo, solo para depurar
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"
TARGET="${1:-HEAD}"

if ! command -v powershell.exe >/dev/null 2>&1; then
  echo "ci-windows: no se encontró powershell.exe; este script corre desde WSL en Windows" >&2
  exit 1
fi

if [[ "$TARGET" == "--worktree" ]]; then
  SHA=""
  LABEL="worktree-$(git rev-parse --short=12 HEAD)"
else
  SHA="$(git rev-parse --verify "${TARGET}^{commit}")"
  LABEL="${SHA:0:12}"
fi

# powershell.exe hereda una ruta de WSL como carpeta actual y avisa; se llama desde C:.
windows_profile() {
  (cd /mnt/c && powershell.exe -NoProfile -Command \
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8; Write-Output $env:USERPROFILE') | tr -d '\r'
}

PROFILE_WIN="$(windows_profile)"
RUN="$(date +%Y%m%dT%H%M%S)-$LABEL"
RUN_WIN="${PROFILE_WIN}\\lux-ci\\${RUN}"
RUN_WSL="$(wslpath -u "$RUN_WIN")"
mkdir -p "$RUN_WSL"

LOG_DIR="$ROOT/.ci-logs"
mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/$(date +%Y%m%dT%H%M%S)-windows-${LABEL}.log"

if [[ -n "$SHA" ]]; then
  git archive --format=tar -o "$RUN_WSL/source.tar" "$SHA"
  git show "$SHA:scripts/ci-windows.ps1" >"$RUN_WSL/ci-windows.ps1"
else
  # Archivos versionados y nuevos no ignorados, sin los borrados.
  git ls-files -z --cached --others --exclude-standard |
    while IFS= read -r -d '' file; do
      if [[ -f "$file" ]]; then printf '%s\0' "$file"; fi
    done |
    tar --null -T - -cf "$RUN_WSL/source.tar"
  cp scripts/ci-windows.ps1 "$RUN_WSL/ci-windows.ps1"
fi

set +e
(
  cd /mnt/c &&
    powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass \
      -File "${RUN_WIN}\\ci-windows.ps1" -RunDir "$RUN_WIN" -Label "$LABEL"
) 2>&1 | tr -d '\r' | tee "$LOG"
status=${PIPESTATUS[0]}
set -e

if [[ "$status" -eq 0 ]]; then
  echo "ci-windows: VERDE ${SHA:-$LABEL}" | tee -a "$LOG"
else
  echo "ci-windows: ROJO ${SHA:-$LABEL} (código $status)" | tee -a "$LOG"
  echo "la copia queda en $RUN_WIN para revisarla" | tee -a "$LOG"
fi
echo "registro: $LOG"
exit "$status"
