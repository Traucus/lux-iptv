# Proposal: C02 Remove Dead Playback Stacks

**Estado:** APROBADA por fase el 2026-11-30 ("Autorizo la fase 1"). Sigue el plan (`docs/planning/PLAN-REMEDIACION.md`, C02 y sección 2.3).

## Intent

Dejar un solo camino de reproducción en el código: libmpv en proceso con la URL de origen.

## Scope

### In Scope

Borrar, con sus tests y helpers huérfanos:

- Motores de Chromium: `renderer/services/media-engine*`, `hls-client.ts`.
- `PlayerPlaceholder`.
- `shared/player-product-guards.ts`. Su comprobación de que el preload compila a CommonJS ya existía como test en `tests/integration/preload.test.ts` y se conserva ahí.
- Proxy completo: `main/services/stream-proxy*`, `hls-rewrite.ts` y el canal `player:getProxiedUrl` (handler, esquema, preload, tipos del renderer y mock de `index.html`).
- `renderer/lib/fps-monitor.ts`.
- Dependencias `hls.js` y `mpegts.js`.
- Specs `stream-proxy` y `media-harness`, con las utilidades de test que describían (mock de media, servidor de fixtures `.m3u8` y fixtures de Playwright).

Actualizar:

- CSP: `media-src` deja de permitir `http://127.0.0.1:*` y `http://localhost:*`, que solo servían al proxy.
- Specs `desktop-shell` (canales reales; sin `getProxiedUrl`), `renderer-quality` (CSP sin proxy) y `player-core`.
- Textos que quedaban falsos: la fila de las specs borradas en `openspec/specs/SPEC-HEALTH.md` y el comentario de `shared/types/player.ts`. Sus rutas se agregaron a la política durante el paquete. `CHECKLIST.md` no nombraba nada de lo borrado.
- Requisito "55 FPS During Playback": se reemplaza por contadores de frames perdidos de mpv, que se implementan en C11. Es un supuesto del plan que se confirma con esta spec: el monitor borrado medía los cuadros de Chromium, no los del video.

### Out of Scope

- Cambiar cómo se reproduce: `/watch` y `player:play` no cambian.
- Endurecer la CSP y las credenciales en logs (C05).
- El `luxAPI` falso de `index.html`, salvo quitar la entrada del canal borrado (C03).
- `db/repo.ts` (se borra en C06).

## Cambio de comportamiento al cerrar la app

`before-quit` esperaba a que parara el proxy y después cerraba la base. Electron no espera esa promesa, así que el cierre, que es el que escribe en disco la copia de la base que mantiene main, dependía de que el proxy parara antes de que saliera el proceso. Ahora la base se cierra dentro del mismo evento. Si la escritura falla, la excepción es síncrona y Electron puede mostrar su diálogo de error; antes quedaba en una promesa rechazada. El problema de los dos dueños de la base sigue hasta C06: tras un intento de ingesta fallido, o si se cierra la app con una ingesta en curso, la copia de main puede sobrescribir lo que el worker haya guardado. Ningún test cubre `before-quit`; se prueba en Windows con C06.

## Controles afectados

La comprobación "la ruta de reproducción no importa motores de Chromium" desaparece junto con esos motores: sin el módulo ni las dependencias, un import de `hls.js`, `mpegts.js` o `media-engine` ya no compila. La comprobación de `SPEC-HEALTH` dentro de `src/` también se quita, porque no protege comportamiento del producto.

## Risks

| Riesgo | Mitigación |
|---|---|
| Algo vivo dependía del proxy | `player:play` usa la URL de origen; búsqueda de importadores, typecheck y tests |
| Baja la cobertura al borrar código que sí tenía tests | Medir antes y después y registrar la nueva base |
| Se pierde un test que protegía comportamiento vivo | Revisar cada test borrado y cada aserción quitada |

## Rollback

Un solo commit de producto; se revierte entero.
