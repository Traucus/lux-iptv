# Tasks: C02 Remove Dead Playback Stacks

## 1. Antes de borrar

- [x] 1.1 Caso de CSP sin loopback: falló antes del cambio. La comprobación de preload CommonJS ya existía en `tests/integration/preload.test.ts`; un test nuevo que la duplicaba se descartó tras la revisión

## 2. Borrado y ajustes

- [x] 2.1 Código y tests huérfanos borrados
- [x] 2.2 Sin `player:getProxiedUrl` ni arranque del proxy
- [x] 2.3 Tests ajustados. Las comprobaciones del proxy pasan a exigir que el canal no exista; se quitó la aserción sobre `createMediaEngine` en `video-player.test.tsx`
- [x] 2.4 CSP
- [x] 2.5 `hls.js` y `mpegts.js` desinstaladas. El lockfile solo pierde 36 líneas
- [x] 2.6 Specs vigentes y `SPEC-HEALTH.md`. `CHECKLIST.md` no necesitaba cambios

## 3. Cierre

- [x] 3.1 Sin imports ni llamadas a lo borrado. Quedan menciones en: tests, escenarios y requisitos que exigen que no exista; notas "Previously" o "removed in C02"; `00-initial-spec.md`, `SPEC-HEALTH.md` y el ADR, que son historia; el comentario de `VideoPlayer.tsx`, que dice que esos motores no se usan; `db/repo.ts` (se borra en C06); la migración `0001`, que no se edita; y `openspec/config/testing-capabilities.yaml`, que sigue hablando de tests de HLS.js y está fuera de este paquete
- [x] 3.2 En verde: 72 archivos y 700 tests; lint 0 errores y 17 advertencias. Cobertura: sentencias y líneas 78,63 % (antes 75,55), ramas 80,68 % (79,97), funciones 69,24 % (64,36)
- [x] 3.3 Revisión por un agente que no implementó: sin bloqueantes funcionales; corregidos la tarea 3.1, los comentarios falsos, los deltas de spec, la descripción de `before-quit` y el test duplicado
- [x] 3.4 Commit `66a9901` y CI local verde sobre ese commit
