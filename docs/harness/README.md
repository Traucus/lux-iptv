# Harness — cómo trabajamos

El agente propone e implementa.
El disco y los comandos del repo demuestran.
Nadie declara terminado en el chat.

Esto vale en cualquier proyecto. El comando de “verde” y el enchufe del agente
(OpenCode, Cursor, otro) se definen en cada repo, no aquí.

## Reglas

1. Un worktree, un trabajo, como máximo una spec viva.
   Si el árbol tiene basura de otra cosa, se limpia o esa basura *es* el trabajo.
   No se empieza un segundo tema encima.

2. Cada trabajo nombra qué puede tocar. Lo demás no se escribe
   y no entra en el commit.

3. “Verde” es lo que ese repo ya usa para validar (en Lux: typecheck, lint y test;
   en SSO: su verify). Rojo no se commitea.
   Si el chequeo no se pudo correr, no es verde.

4. Una spec que no coincide con el código no se implementa: se actualiza o se tira.

5. Secretos fuera de git y fuera de la config del agente.

6. Quien implementa no aprueba su propio trabajo ni commitea en silencio.

7. No se apaga un control para que pase el change. Si hay que cambiar un control,
   lo decide una persona y queda escrito.

8. Linux no firma lo que pide Windows (ni al revés).

9. Una excepción la da una persona y tiene fecha de vencimiento.
    No vale para las reglas 2, 3, 5 y 6.

10. Memoria persistente: en tareas de más de 2 pasos, el agente crea y
    mantiene `todo.md` en la raíz del workspace. Plan primero; marcar
    progreso antes de cada edición.

11. Terminal: crear, modificar o borrar archivos solo con las
    herramientas nativas (`write`, `edit`, `apply_patch`). Prohibido
    reescribir el disco con redirecciones de shell (`echo >`, `echo >>`,
    `cat >`, `cat >>`, `cat <<EOF >`, `tee`), `sed -i` o scripts ad-hoc.
    El plugin de alcance no intercepta bash.
    Permitidos: `git status`, `git diff`, `git log`, `ls`, `cat`, `rg`,
    `npm run typecheck`, `npm run lint`, `npm test`, `npx vitest`.
    Prohibidos: `rm -rf`, `git commit --no-verify`, `git push --force`.
    `npm install` / `npm uninstall` de un paquete solo si la spec de la
    tarea lo aprobó antes.

12. Capas: el grafo de imports lo enforcea ESLint (`no-restricted-imports`).
    Permitido: renderer → shared; main → shared.
    Prohibido: renderer → main / electron / Node; shared → main o renderer;
    dominio/servicios (src/main, src/main/services) → React o UI de
    renderer. Aliases: @shared, @main, @renderer.

13. Calidad: un change de producto no está terminado si baja la cobertura
    o introduce `any`. `no-explicit-any` es error; `max-lines` 300.
    El gate vigente de Vitest es líneas 65%, funciones 55% y sentencias
    65% (`test:coverage`). El 80% escrito es DOCUMENTED TARGET,
    NOT ENFORCED GATE.

14. Spec-first: la regla de governance prevista es que todo change de
    código de producto exige un change de OpenSpec aprobado antes de
    implementarlo. El enforcement por máquina de que esa spec exista NO
    está implementado. No se agregan paths de producto a `current.yml`
    hasta que esa spec exista y esté aprobada.

## Decisiones vigentes

Estas frases registran decisiones ya autorizadas. No agregan controles.

- Milestone de producto: "Stabilize the desktop player." El checkpoint
  concreto siguiente, dentro de ese milestone, es la interacción Windows
  HWND / OSD. El checklist de Windows es validación de apoyo. No redefine
  el milestone, y FA-17 tampoco lo es.
- Autoridad de modelos: `~/.config/opencode/opencode.json`, campo
  `agent.*.model`. La tabla inyectada en el prompt del orquestador es
  STALE y NON-AUTHORITATIVE.

### Decisiones del 2026-11-30 (G0)

Detalle en `docs/planning/G0-DESBLOQUEO-ARNES.md`. A diferencia de las
anteriores, estas sí cambian controles.

- Plan de remediación aprobado el 2026-11-26:
  `docs/planning/PLAN-REMEDIACION.md`. Orden C00–C18, un paquete vivo a la
  vez. La base pasa a `better-sqlite3` con WAL (sujeta a la prueba previa
  de C03); la licencia se elimina y se rehace en F14; el refresh refleja al
  proveedor; un cambio de dominio o usuario purga todo; navegación por
  teclado propia; XMLTV entra en Lux Desktop. El milestone no cambia; el
  checkpoint HWND / OSD lo atiende C04, después de C00–C03.
- Regla 14, aprobación por fase: quedan aprobadas las specs de la fase en
  curso que respeten el plan. La persona autoriza cada fase al empezarla.
  El agente se detiene ante una dependencia no prevista, un borrado fuera
  de la lista del plan o un cambio de decisión. La política de cada paquete
  nombra sus rutas.
- Commits: uno al cerrar cada paquete, anunciado y con las verificaciones
  en verde. Push solo a la rama de trabajo `feat/lux-iptv-player-mpv`. Sin
  push a `main`, merge, push forzado ni `--no-verify`.
- Revisión (regla 6): un agente que no implementó revisa cada paquete antes
  del commit. La persona valida al cerrar la fase.
- `package.json`, `package-lock.json` y `.env.example` son rutas
  protegidas: solo entran si `current.yml` las nombra con su ruta exacta.
  La persona revisa esos cambios de política al cerrar la fase.
- CI local en lugar de GitHub Actions. En Linux, `scripts/ci-local.sh`
  verifica un commit en una copia limpia y `.githooks/pre-push` lo ejecuta
  sobre la punta de cada rama que se publica. No revisa los commits
  intermedios: el agente ejecuta el script sobre cada commit de paquete al
  crearlo. El CI de Windows, también local, llega en C03. El registro queda
  en `.ci-logs/`, fuera de git.
- Comandos de shell que se suman a la regla 11, incluida la excepción para
  mover y borrar con `git mv` y `git rm`: `git add`, `git commit`,
  `git push` a la rama de trabajo, `git mv` y `git rm` cuando el paquete lo
  pida, y `bash scripts/ci-local.sh`. El script borra con `rm -rf` solo la
  carpeta temporal que él mismo crea.
- C03, autorizado con la fase 1: el CI local de Windows es
  `bash scripts/ci-windows.sh [ref]`, lanzado desde WSL. Copia el código a
  una carpeta nueva bajo `lux-ci` en el perfil de Windows y ahí instala
  dependencias, compila, genera el instalador y hace el smoke de la app sin
  instalar. Descarga dependencias, cabeceras y `libmpv` a las cachés del
  usuario de Windows. No instala la app ni otros programas. Borra solo lo
  que él creó, y solo si terminó en verde: la copia del código, su archivo
  comprimido y la carpeta temporal `lux-smoke-*` que usó su propio smoke.
  La opción `--worktree`
  sirve para depurar; la evidencia es la corrida sobre un commit. No lo
  ejecuta ningún hook: el agente lo corre sobre el commit de cada paquete
  que toque Windows.
- Con el mismo fin, `bash scripts/ci-windows.sh` se suma a la regla 11.
  Desde C03, `scripts/ci-local.sh` también ejecuta el build de la app.
- Correcciones del mismo día, pedidas por la persona: `pre-commit` autoriza
  con la política que queda en el commit (la del índice), así que un cambio
  de política se prepara junto con lo que habilita, o antes. También admite
  nombres no ASCII. El plugin valida en su código el destino de los
  archivos movidos, pero hay evidencia de que no carga en OpenCode 2.3.2:
  hoy el control que se aplica es el hook. Detalle y pendientes en el
  documento de G0.

## Qué cuenta como evidencia

Un hallazgo o un “listo” sin comando pegado o sin ruta de archivo no cuenta.
Un número se copia de una salida, no se escribe de memoria.

## Qué no es este archivo

No es la lista de hooks, ni el plugin, ni el CI.
Es el acuerdo. Si algo de arriba se discute otra vez en el chat,
este archivo no se está usando.
