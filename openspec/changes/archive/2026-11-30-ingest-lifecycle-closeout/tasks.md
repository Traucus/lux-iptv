# Tasks: C00 Ingest Lifecycle Closeout

Aprobado el 2026-11-30.

## 0. Previas

- [ ] 0.1 Respaldo del árbol de trabajo: **no se hizo, por decisión del usuario**
- [x] 0.2 G0 aprobado y aplicado (`22069ec`)
- [x] 0.3 `opencode.json`, `.atl/`, `role-separation.js` y `.gentle-ai-default-agent.json` quedan sin tocar y fuera de los commits (6A)
- [x] 0.4 Política `c00-ingest-lifecycle-closeout` activa

## 1. Test que falla

- [x] 1.1 En `tests/unit/features/IngestProgressHost.test.tsx`: error en `/ingest` y salir, sin diálogo
- [x] 1.2 Lo mismo con cancelado
- [x] 1.3 Error en otra ruta, entrar en `/ingest` y salir, sin diálogo
- [x] 1.4 En ejecución en `/ingest` y salir, con diálogo (protege lo que ya funciona)
- [x] 1.5 Ejecutar y comprobar que 1.1 a 1.3 fallan

## 2. Corrección

- [x] 2.1 En `IngestProgressHost.tsx`, un efecto que limpie el estado cuando la ruta sea `/ingest` y la fase sea `ERROR` o `CANCELLED`
- [x] 2.2 Comprobar que 1.1 a 1.4 pasan

## 2b. Test intermitente

- [x] 2b.1 En `tests/unit/queries/queries.test.tsx`, solo en el caso `useClearTmdbKey`, evitar que se recolecte la clave `['tmdb','hasKey']`
- [x] 2b.2 Causa confirmada con una espera temporal (fallaba siempre; con el arreglo pasa). El archivo pasó 40 corridas seguidas; antes falló 1 de 40

## 2c. Huecos de cobertura encontrados al verificar

- [x] 2c.1 Ningún test ejecutaba el flujo Xtream del worker ni la emisión de `ERROR`. Dos tests en `tests/integration/ingest-lifecycle-persistence.test.ts`

## 2d. Correcciones tras la revisión independiente

La corrección de 2.1 (limpiar según la ruta) se reemplazó por esta.

- [x] 2d.1 Tests con página y aviso juntos (`tests/unit/features/ingest-ownership.test.tsx`): 4 fallaban antes
- [x] 2d.2 El aviso global se oculta solo si la página muestra el suyo; la página filtra por `jobId`
- [x] 2d.3 El temporizador de `DONE` se cancela con cada evento nuevo y al desmontar
- [x] 2d.4 Saneado del texto de error hacia la pantalla: 4 casos fallaban antes
- [x] 2d.5 Tests de aborto reforzados; comprobado que fallan al quitar la señal en `pipeline.ts` y `catalogs.ts`

## 3. Cierre

- [x] 3.1 `npm run typecheck`, `npm run lint`, `npm test`, `npm run test:coverage` en verde
- [x] 3.2 Cobertura sobre la base (sentencias y líneas 71,66 %, funciones 62,88 %)
- [x] 3.3 Revisión por un agente que no implementó: dos pasadas, sin bloqueantes. La persona valida al cerrar la fase
- [x] 3.4 Commit `518e317` sin los archivos fuera de alcance; CI local verde sobre ese commit
