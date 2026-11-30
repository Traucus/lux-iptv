# G0 — Desbloquear el arnés

**Estado:** APROBADO el 2026-11-30. El usuario respondió "no respaldemos, sigamos adelante" a la propuesta recomendada (CI local, 1A, 2A, 3A, 5A, 6A). Se aplicó sin respaldo por decisión suya. Donde las secciones siguientes digan otra cosa, vale "Ajustes aprobados".

## Ajustes aprobados

- **Revisión de la política:** con commits por paquete y validación por fase, la persona revisa los cambios de `current.yml` **al cerrar la fase**, después del commit. Un agente que no implementó revisa antes del commit.
- **CI local** en lugar de GitHub Actions:
  - `scripts/ci-local.sh [ref]` clona el commit en una carpeta temporal y ejecuta `npm ci`, `typecheck`, `lint` y `test:coverage`. Deja el registro en `.ci-logs/`.
  - `.githooks/pre-push` lo ejecuta sobre la punta de cada rama que se publica, no sobre los commits intermedios; esos se verifican al crear cada commit de paquete. Rechaza el push si el script local difiere del que va en el commit.
  - `.github/workflows/harness-ci.yml` se borra solo después de que el CI local haya corrido.
  - No cubre Windows ni el build. El CI local de Windows llega en C03 y sustituye al job de GitHub previsto en el plan.
  - Se pierde la comprobación independiente: el hook solo actúa donde está activado.
- **Corrección tras la revisión:** `pre-commit` lista los cambios con `--no-renames`. Antes, un renombrado ocultaba la ruta de origen.
- **Corregidas después de G0** (el 2026-11-30, a pedido del usuario: "Corrige las tres debilidades"): `pre-commit` lee la política del índice y no del árbol; el hook lista las rutas con `-z`, así admite los nombres no ASCII que la política permite; y el código del plugin valida el destino de `*** Move to:`, lee las cabeceras recortadas y bloquea las que no reconoce. Se probaron en repos desechables. La revisión encontró además que el cambio de rutas dejaba sin buscar secretos si git heredaba `GIT_LITERAL_PATHSPECS`: corregido y comprobado. El hook también deja de ignorar un fallo de `git diff --numstat`.
- **El plugin de OpenCode no cuenta como control activo.** Según el revisor, el log local de OpenCode del 2026-11-02 registra que `harness-scope.js` no carga (`Plugin must export a default definition with an id and an effect or setup function`); no se verificó la versión de ese día, y el binario instalado, 2.3.2, mantiene ese requisito. Según ese binario, la 2.3.2 además llama `patch` a la herramienta y `patchText` a su argumento, que el plugin no contempla. No se probó abriendo OpenCode. Portarlo es un trabajo aparte, sin decidir.
- **Pendientes sin cambiar:**
  - `pre-push` no detecta un `ci-local.sh` sin seguimiento al publicar una ref que no lo contiene.
  - Un commit puede ampliar la política y usar la ampliación a la vez, y `git commit --amend` compara contra `HEAD`, así que puede dejar un commit con una ruta que su política final no permite. Lo cubre la revisión de la persona al cerrar la fase.
  - Si falla `git diff` al listar los cambios, el hook no se entera y deja pasar el commit.
  - Con una política que permita `**`, un archivo de la raíz llamado como `0:nombre` no se analiza en busca de secretos.
- La política de G0 suma `.github/workflows/**`, `scripts/ci-local.sh` y `.gitignore`.
- `.githooks/pre-push` necesita permiso de ejecución (`chmod +x`).
- El push se hace al cerrar la fase, tras avisar qué se publica.

Es un change de proceso. No incluye código de producto (regla 7: cambiar un control lo decide una persona y queda escrito).

## Problema

- `.githooks/pre-commit` y `.opencode/plugins/harness-scope.js` vetan siempre `package.json` y `package-lock.json`. C01, C02, C03 y paquetes posteriores necesitan cambiarlos.
- `.env.example` cae en el veto `.env.*`. C01 tiene que quitarle las variables de licencias.
- `current.yml` (harness-v2.5) no permite `src/**`, `tests/**`, `openspec/**` ni `docs/planning/**`.
- Hay tres changes antiguos abiertos en `openspec/changes/`; la regla 1 admite una spec viva.

## Qué cambia

| Ruta | Hoy | Propuesta |
|---|---|---|
| `package.json`, `package-lock.json` | Nunca | **Protegida:** solo si `current.yml` la nombra con su ruta exacta |
| `.env.example` | Nunca | Protegida, igual que arriba |
| `.env`, `.env.local` y demás `.env.*` | Nunca | Nunca |
| `openspec/config.yaml` | Nunca | Nunca |

Un comodín como `**` **no** abre una ruta protegida.

### Lo que se pierde

Hoy el veto resiste aunque alguien edite `current.yml`. Con la propuesta, quien pueda editar `current.yml` puede abrir `package.json`, y la política actual permite editar `.harness/policies/**`. La defensa pasa a ser que **una persona revise cada cambio de `current.yml`** antes del commit. Si no quieres asumirlo, la alternativa es dejar el veto y que una persona haga a mano todos los cambios de dependencias.

## Cambios exactos

### 1. `.githooks/pre-commit`

Reemplazar la función `is_never_allowed` completa por:

```bash
is_never_allowed() {
  local rel="$1"
  local base="${rel##*/}"
  case "$base" in
    .env.example)
      return 1
      ;;
    .env|.env.*)
      return 0
      ;;
  esac
  if [[ "$rel" == "openspec/config.yaml" ]]; then
    return 0
  fi
  return 1
}

is_protected() {
  local base="${1##*/}"
  case "$base" in
    package.json|package-lock.json|.env.example)
      return 0
      ;;
  esac
  return 1
}

is_named_exactly() {
  local rel="$1"
  local entry
  for entry in "${ALLOWED[@]}"; do
    if [[ "$rel" == "$entry" ]]; then
      return 0
    fi
  done
  return 1
}
```

Dentro del bucle, justo después del bloque `if is_never_allowed`, agregar:

```bash
  if is_protected "$rel" && ! is_named_exactly "$rel"; then
    echo "pre-commit: protected path must be named exactly in current.yml: $rel" >&2
    exit 1
  fi
```

Ampliar el disparador de la verificación, porque hoy un cambio de dependencias no la ejecuta:

```bash
  case "$rel" in
    src/*|native/*|tests/*|package.json|package-lock.json)
      run_verify=1
      ;;
  esac
```

### 2. `.opencode/plugins/harness-scope.js`

Reemplazar la constante:

```js
const PROTECTED_BASENAMES = new Set(["package.json", "package-lock.json", ".env.example"])
```

En `isNeverAllowed`, reemplazar las dos primeras comprobaciones por:

```js
  if (base === ".env" || (base.startsWith(".env.") && base !== ".env.example")) return true
```

En el bucle de rutas, justo después del bloque `if (isNeverAllowed(...))`, agregar:

```js
        if (PROTECTED_BASENAMES.has(path.posix.basename(rel)) && !policy.allowed.includes(rel)) {
          throw new Error(`harness-scope: protected path must be named exactly in current.yml: ${rel}`)
        }
```

Este plugin solo actúa en OpenCode. En Claude Code la disciplina es manual; el control en el commit es el hook.

### 3. `.harness/policies/current.yml` para el commit de G0

```yaml
id: harness-v2.6-g0
allowed:
  - AGENTS.md
  - todo.md
  - docs/harness/**
  - docs/planning/**
  - docs/audits/**
  - .harness/policies/**
  - .opencode/plugins/harness-scope.js
  - .githooks/**
  - openspec/changes/**
```

`.opencode/plugins/role-separation.js` queda fuera a propósito: es ajeno a G0.

### 4. `docs/harness/README.md`, sección "Decisiones vigentes"

Agregar:

```markdown
- Plan de remediación aprobado el 2026-11-26: `docs/planning/PLAN-REMEDIACION.md`.
  Orden C00–C18, un paquete vivo a la vez. El plan no autoriza código: cada
  paquete necesita su change de OpenSpec aprobado.
- Decisiones del plan: la base pasa a `better-sqlite3` con WAL (sujeta a la
  prueba previa de C03); la licencia se elimina y se rehace en F14; el refresh
  refleja al proveedor; un cambio de dominio o usuario purga todo; navegación
  por teclado propia; XMLTV entra en Lux Desktop.
- `package.json`, `package-lock.json` y `.env.example` son rutas protegidas:
  solo entran si `current.yml` las nombra con su ruta exacta, y una persona
  revisa ese cambio antes del commit.
```

El milestone vigente no cambia. C04 es el paquete que atiende el checkpoint HWND / OSD y va después de C00–C03; aprobar G0 acepta ese orden.

### 5. Archivar los changes antiguos

Mover `lux-iptv-player`, `lux-iptv-mvp` y `lux-iptv-f2-secure-source` a `openspec/changes/archive/2026-11-30-<nombre>/`. La aprobación autorizó al agente a usar `git mv`.

```bash
for c in lux-iptv-player lux-iptv-mvp lux-iptv-f2-secure-source; do
  git mv "openspec/changes/$c" "openspec/changes/archive/2026-11-30-$c"
done
```

## Comprobación antes de dar G0 por hecho

Probar el hook dejando preparado (`git add`) cada caso, sin confirmar el commit con contenido de prueba:

| Caso | Resultado esperado |
|---|---|
| `package.json` sin estar en `current.yml` | Rechazado como protegido |
| `package.json` cubierto solo por `**` | Rechazado como protegido |
| `package.json` nombrado exacto | Aceptado y ejecuta la verificación |
| `.env.local`, aun nombrado exacto | Rechazado como nunca permitido |
| `.env.example` nombrado exacto | Aceptado |
| `package-lock.json` sin nombrar | Rechazado como protegido |
| Renombrar o borrar una ruta protegida sin nombrarla | Rechazado como protegido |

El hook se puede ejecutar solo, sin hacer commit: `.githooks/pre-commit`.

## Aprobación

- [x] La tabla de rutas y la pérdida descrita en "Lo que se pierde"
- [x] El texto de las decisiones y el orden
- [x] Archivar los tres changes con `git mv`, hecho por el agente
- [x] Que el agente aplique los cambios

Aprobado por: el usuario, en el chat ("no respaldemos, sigamos adelante")  Fecha: 2026-11-30
