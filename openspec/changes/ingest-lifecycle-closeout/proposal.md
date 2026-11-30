# Proposal: C00 Ingest Lifecycle Closeout

**Estado:** APROBADA el 2026-11-30 (opción 5A de la propuesta que el usuario aceptó con "no respaldemos, sigamos adelante").

## Intent

Cerrar el trabajo de ciclo de vida de la ingesta que está sin commitear, corregir el modal que reaparece y dejar escritos sus límites. Paquete C00 de `docs/planning/PLAN-REMEDIACION.md`.

Esta spec se escribió **después** de buena parte del código. Describe lo que el diff ya hace y agrega un solo cambio de comportamiento.

## Scope

### In Scope

- Revisar y commitear el diff existente: fases `DONE`, `ERROR` y `CANCELLED`, cierre de la base antes de anunciar, un solo intento a la vez, aborto de la descarga en curso, y mensajes de error con reintento y cierre.
- **Cambio nuevo:** un intento fallido o cancelado que ya se mostró en `/ingest` no reaparece al salir. Afecta a `IngestProgressHost.tsx` y su test.
- **Agregado al plan:** estabilizar el test intermitente `useClearTmdbKey > calls clearKey and resets hasKey cache` (`tests/unit/queries/queries.test.tsx`). El diff no toca ese test ni su hook, pero el hook de commits ejecuta los tests y puede bloquear C00 al azar. Causa probable, según el código: `createWrapper` usa `gcTime: 0`, así que el dato sin observadores puede borrarse antes de leerlo. Solo se toca el test.

### Out of Scope

- Que Cancelar responda durante la persistencia (C08).
- Que un intento cancelado o fallido no deje datos parciales (C08).
- La sobrescritura del catálogo por los dos dueños de la base (C06).
- El borrado de series ante una respuesta que no es una lista (C08).
- Detectar un worker que termina sin enviar mensaje (C08).
- `opencode.json`, `.atl/skill-registry.md`, `.opencode/plugins/role-separation.js`, `.gentle-ai-default-agent.json`: no entran en este commit. Una persona decide si van en un commit de proceso o se descartan.

## Cambios tras la revisión independiente

La primera versión ocultaba el aviso global en toda la ruta `/ingest`. La revisión mostró que así un intento iniciado fuera quedaba invisible. Se sustituyó ese criterio:

- El aviso global se oculta solo mientras la página muestra el suyo, y la página ignora los intentos que no inició.
- El temporizador de `DONE` ya no puede borrar el intento siguiente.
- El texto de error que llega a la pantalla ya no lleva URLs, respuestas del proveedor ni credenciales. Los logs no cambian (C05).
- Los tests de cancelación ahora fallan si la señal no llega a la descarga.

Los cambios respetan el plan, sin dependencias nuevas (aprobación por fase). El escenario aprobado "abrir `/ingest` con un error en pantalla lo descarta" se reemplazó: el error se mantiene hasta que el usuario lo cierra.

La segunda pasada no dejó bloqueantes. Después de ella se corrigió una fuga con contraseñas con espacios (el saneado recorta hasta el final del texto) y se agregaron tests del filtro por `jobId` y de la cancelación Xtream en el worker; se comprobó que fallan al romper el código. Ese último ajuste no tuvo una tercera pasada.

Pendientes menores:

- Si hay un fallo ajeno en espera y el usuario pulsa Retry, el intento nuevo lo reemplaza casi sin mostrarlo.
- Si se sale de `/ingest` con un intento propio en curso, la fuente no se guarda al terminar (ya ocurría antes; C08 la guarda desde main).
- `ListRefreshButton` sigue ignorando los errores de arranque distintos de `NOT_FOUND` (ya ocurría antes; va en C08).

## Límites conocidos que quedan tras C00

| Límite | Efecto | Se resuelve en |
|---|---|---|
| `persistBatches` es síncrono | Cancelar no se atiende mientras se guarda | C08 |
| Xtream guarda por sección | Cancelar o fallar deja las secciones ya guardadas. La spec antigua `lux-iptv-mvp` pedía que no quedara nada: **no se cumple** | C08 |
| Tras `ERROR`, main no recarga su copia de la base | Al salir, main puede sobrescribir lo que guardó el worker | C06 |

Hasta C08 no conviene usar la app con datos que importen.

## Affected Areas

| Área | Archivos |
|---|---|
| Main | `ipc/handlers/ingest.ts`, `services/ingest-orchestrator.ts`, `services/m3u-client.ts`, `services/xtream-client/{catalogs,http}.ts`, `workers/ingest-worker.ts`, `workers/ingest-worker/{abort,messages,pipeline}.ts` |
| Renderer | `components/molecules/ProgressOverlay.tsx`, `features/ingest/{IngestPage,IngestProgressHost}.tsx`, `queries/use-ingest.ts` |
| Shared | `types/{ingest,ipc}.ts` |
| Tests | 3 modificados y 3 nuevos |

Sin dependencias nuevas.

## Política de alcance propuesta

Se activa **solo después de aprobar esta spec** y requiere G0 (para archivar los changes antiguos).

```yaml
id: c00-ingest-lifecycle-closeout
allowed:
  - todo.md
  - .harness/policies/current.yml
  - openspec/changes/ingest-lifecycle-closeout/**
  - src/main/ipc/handlers/ingest.ts
  - src/main/services/ingest-orchestrator.ts
  - src/main/services/m3u-client.ts
  - src/main/services/xtream-client/catalogs.ts
  - src/main/services/xtream-client/http.ts
  - src/main/workers/ingest-worker.ts
  - src/main/workers/ingest-worker/abort.ts
  - src/main/workers/ingest-worker/messages.ts
  - src/main/workers/ingest-worker/pipeline.ts
  - src/renderer/components/molecules/ProgressOverlay.tsx
  - src/renderer/features/ingest/IngestPage.tsx
  - src/renderer/features/ingest/IngestProgressHost.tsx
  - src/renderer/queries/use-ingest.ts
  - src/shared/types/ingest.ts
  - src/shared/types/ipc.ts
  - tests/unit/components/molecules.test.tsx
  - tests/unit/features/IngestPage.test.tsx
  - tests/unit/features/IngestPage.lifecycle.test.tsx
  - tests/unit/features/IngestProgressHost.test.tsx
  - tests/unit/features/ingest-ownership.test.tsx
  - tests/unit/ingest-lifecycle.test.ts
  - tests/unit/queries/queries.test.tsx
  - tests/integration/ingest-lifecycle-persistence.test.ts
```

## Risks

| Riesgo | Mitigación |
|---|---|
| El diff es grande y se escribió sin spec | Lo revisa alguien que no lo implementó (regla 6) |
| El usuario cree que Cancelar ya funciona | Límites escritos aquí y en la spec |

## Rollback

Es un solo commit de producto; se revierte entero. No cambia el esquema de la base.

## Aprobación

Aprobado por: el usuario, en el chat  Fecha: 2026-11-30
