# Auditoría completa del proyecto Lux IPTV

**Fecha:** 2026-11-01  
**Alcance:** especificaciones, changes activos y archivados, arquitectura, código, diseño UX, flujos, persistencia, integración nativa y pruebas.  
**Método:** auditoría read-only en tres rondas de validación, spot-checks con CodeGraph y ejecución de los gates disponibles. La última ronda estática no agregó hallazgos.  
**Estado del código durante la auditoría:** no se modificó código de producto.

## Resumen ejecutivo

El proyecto no está vacío ni carece de arquitectura. El problema central es la desalineación de contratos entre specs, renderer, IPC, workers, persistencia y código nativo.

**775 tests en verde no significan que los flujos estén sanos.** Muchos tests validan unidades aisladas, mocks o comportamientos que después no están conectados en producción.

No se confirmó un P0 estático, pero sí existen hallazgos P1 en ingesta, persistencia, reproducción, seguridad y navegación. Windows/HWND/libmpv todavía no tiene certificación runtime suficiente.

### Lectura rápida para el equipo

1. Atacar primero el lifecycle de ingesta y la persistencia.
2. Cerrar después los contratos nativos de playback y los riesgos de seguridad.
3. Reparar el harness E2E antes de utilizarlo como gate.
4. Reconciliar las contradicciones de specs con decisiones humanas.
5. Validar finalmente los flujos reales en Windows/HWND/libmpv.

## Prioridades

| Prioridad | Significado |
|---|---|
| P0 | Bloqueo crítico confirmado o riesgo inmediato severo. |
| P1 | Flujo central roto, pérdida/corrupción potencial de datos, seguridad o bloqueo de release. |
| P2 | Defecto funcional acotado, inconsistencia UX o incumplimiento parcial de contrato. |
| P3 | Deuda, código muerto o diagnóstico desconectado sin impacto directo demostrado. |

## Cobertura de la auditoría

- **16 fuentes canónicas/documentales** validadas.
- **54 requisitos y 111 escenarios** canónicos.
- **3 changes activos:** 21/21 archivos revisados.
- **4 changes archivados:** 41/41 archivos revisados.
- **92 requisitos vigentes** provenientes de changes.
- Flujos de planning: **3 FUNCIONA / 9 PARCIAL**.

### Requisitos canónicos

| Módulo | FUNCIONA | ROTO | PARCIAL | FALTA | NECESITA-AJUSTE |
|---|---:|---:|---:|---:|---:|
| player-core | 11 | 1 | 4 | 0 | 0 |
| desktop-shell | 6 | 0 | 1 | 0 | 1 |
| catalog-schema | 3 | 1 | 0 | 0 | 2 |
| ingestion-capture | 5 | 0 | 1 | 0 | 1 |
| renderer-quality | 5 | 0 | 0 | 0 | 1 |
| stream-proxy | 3 | 2 | 1 | 0 | 0 |
| media-harness | 0 | 0 | 0 | 0 | 5 |
| **Total** | **33** | **4** | **7** | **0** | **10** |

### Requisitos de changes activos y archivados

| Alcance | FUNCIONA | ROTO | PARCIAL | FALTA | NECESITA-AJUSTE |
|---|---:|---:|---:|---:|---:|
| Ingest/catalog activo | 2 | 2 | 3 | 0 | 1 |
| Enrichment/TMDB activo | 2 | 1 | 4 | 0 | 1 |
| IPC/degraded activo | 4 | 0 | 2 | 0 | 1 |
| UI activa | 5 | 0 | 4 | 0 | 0 |
| Vault/refresh activo | 6 | 1 | 0 | 0 | 0 |
| Shell/catalog archivado | 12 | 0 | 1 | 0 | 1 |
| Player/harness archivado | 19 | 1 | 0 | 0 | 0 |
| Ingestion/renderer archivado | 11 | 0 | 0 | 0 | 2 |
| Proxy archivado | 5 | 1 | 0 | 0 | 0 |
| **Total** | **66** | **6** | **14** | **0** | **6** |

`FALTA: 0` no significa “producto terminado”: varios faltantes históricos quedaron clasificados como specs obsoletas o requisitos reemplazados.

## Hallazgos P1

### 1. Ingesta local M3U: flujo roto de punta a punta

La UI genera `file://`, pero la validación solamente acepta HTTP(S). Incluso si se omitiera esa validación, el worker siempre usa `fetchM3U`; el helper local existe, pero no tiene caller productivo.

**Evidencia:**

- `src/renderer/features/ingest/CredentialsForm.tsx:27,46-49,164-179`
- `src/main/workers/ingest-worker/pipeline.ts:5,64-72`
- `src/main/services/m3u-client.ts:141-159`

**Estado:** ROTO.  
**Esfuerzo estimado:** 0.5–1 día.

### 2. Cancelar ingesta se reporta como finalización exitosa

El worker publica `DONE` inmediatamente al recibir `CANCEL`. El orquestador lo transforma en éxito, recarga el catálogo y termina el worker sin esperar un cierre ordenado del pipeline.

**Evidencia:**

- `src/main/workers/ingest-worker.ts:14-23`
- `src/main/services/ingest-orchestrator.ts:180-209`

**Impacto:** puede mostrar éxito y exponer datos parcialmente persistidos.

### 3. Un crash del worker deja la UI sin estado terminal

El evento `error` envía solamente `ingest:error`, pero preload no expone esa suscripción. Después se limpia `currentJob`, por lo que polling devuelve `NOT_FOUND`, no `ERROR`.

**Evidencia:**

- `src/main/services/ingest-orchestrator.ts:233-244,261-268`
- `src/preload/index.ts:4-16`
- `src/main/ipc/handlers/ingest.ts:102-105`

Sumado a los overlays duplicados, puede quedar un modal bloqueante sin recuperación:

- `src/renderer/App.tsx:32-37`
- `src/renderer/features/ingest/IngestPage.tsx:164-175`
- `src/renderer/features/ingest/IngestProgressHost.tsx:45-63`

### 4. `DONE` puede adelantarse al flush final de sql.js

En M3U, `emitDone()` ocurre antes del `finally` que cierra la base. El cierre es el que persiste; paralelamente, el orquestador recarga y termina el worker.

**Evidencia:**

- `src/main/workers/ingest-worker/pipeline.ts:129-140`
- `src/main/db/sqljs-adapter.ts:81-89`
- `src/main/services/ingest-orchestrator.ts:194-209`

Es una **condición de carrera estructural confirmada**; la pérdida efectiva de datos no fue runtime-testeada.

### 5. Un error viejo puede matar una ingesta nueva

Después de `DONE`, se limpia `currentJob` sin esperar `terminate()`. El callback `error` no verifica qué worker es dueño del job actual: puede reportar el ID nuevo y terminar el worker nuevo.

**Evidencia:**

- `src/main/services/ingest-orchestrator.ts:99-101,208-209,233-244`

### 6. Refresh tiene dos políticas contradictorias y ambas problemáticas

- Xtream borra todas las series/episodios antes de reinsertar.
- Live/VOD/M3U hacen upserts sin eliminar elementos que desaparecieron del proveedor.

**Evidencia:**

- `src/main/workers/ingest-worker/pipeline.ts:102-108`
- `src/main/workers/ingest-worker/persist.ts:31-72,171-183`
- Contrato activo: `openspec/changes/lux-iptv-mvp/specs/catalog/spec.md:90-95`

**Impacto:** Xtream viola la regla de no borrado; los otros orígenes conservan contenido obsoleto indefinidamente.

### 7. EPG remoto queda desconectado para canales Xtream nuevos

La persistencia hardcodea `xtreamId: null`, pero el handler exige un ID positivo para llamar a `get_short_epg`.

**Evidencia:**

- `src/main/workers/ingest-worker/persist.ts:94-160`
- `src/main/ipc/handlers/epg.ts:76-85`
- Test que enmascara el defecto: `tests/unit/epg-handlers.test.ts:43-48`

### 8. Escrituras lazy de episodios/EPG pueden perderse

Las mutaciones no llaman a `flush()`. Un `reload()` cierra la snapshot en memoria sin persistirla.

**Evidencia:**

- `src/main/db/catalog/series.ts:53-67`
- `src/main/ipc/handlers/epg.ts:42-54`
- `src/main/db/sqljs-adapter.ts:103-113`

### 9. Resume de series lee una clave distinta de la que guarda

Guarda posición usando `currentEpisode.id`, pero al entrar por `/watch/series/:id` consulta usando el ID de la serie.

**Evidencia:**

- `src/renderer/features/player/PlayerPage.tsx:222-233,294-300`

**Impacto:** el resume puede no aparecer o leer un registro equivocado si hay colisión de IDs.

### 10. Aspect ratio no llega a libmpv

La selección cambia estado React y CSS de una superficie placeholder. No hay comando/property nativa de aspecto.

**Evidencia:**

- `src/renderer/features/player/use-video-player.ts:33,195-196`
- `src/renderer/components/organisms/VideoPlayer.tsx:20-31,46-50,100`
- `src/main/player/libmpv-engine.ts:84-116`

**Impacto:** Fit y 16:9 terminan siendo visualmente equivalentes; 4:3/Zoom tampoco modifican el HWND.

### 11. No existe camino para errores de playback posteriores al inicio

El addon consume `END_FILE` internamente, el engine no expone eventos de error/fin y el polling nunca invoca `onError`.

**Evidencia:**

- `native/lux-libmpv/src/addon.cc:326-349`
- `src/main/player/libmpv-engine.ts:23-34`
- `src/renderer/features/player/use-video-player.ts:75-98`

**Impacto:** un stream que falla después de arrancar puede dejar pantalla negra o estado viejo, sin error ni auto-advance confiable.

### 12. Navegación keyboard/TV desconectada en producción

Vite siempre aliás la librería TV al shim. El shim transforma `onSelect` en `onClick`, pero no implementa Enter, Space ni navegación direccional.

**Evidencia:**

- `vite.config.ts:14-22`
- `src/renderer/lib/tv-space-nav-shim.ts:29-47`

El comentario que afirma que producción quita el alias no coincide con el código.

### 13. Subtítulos externos reciben una ruta generalmente inválida

Se usa `File.path`, con fallback a `file.name`; no se usa `webUtils.getPathForFile`. Ese basename llega directamente a `sub-add`.

**Evidencia:**

- `src/renderer/components/organisms/VideoPlayer.tsx:58-64`
- `src/main/player/libmpv-engine.ts:101-103`
- Electron 33: `package.json:50`

### 14. Riesgo de filtración de headers entre reproducciones

La sesión nativa actualiza `http-header-fields` solamente cuando el nuevo mapa no está vacío. Una reproducción sin headers puede heredar cookies/autorización del contenido anterior.

**Evidencia:**

- `native/lux-libmpv/src/addon.cc:408-423`

### 15. Credenciales y URLs sensibles entran en logs

Se registran URLs completas de Xtream/M3U y headers nativos.

**Evidencia:**

- `src/main/workers/ingest-worker/pipeline.ts:69,86`
- `src/main/ipc/handlers/ingest.ts:30`
- `src/main/ipc/handlers/player.ts:174-188`
- `native/lux-libmpv/src/addon.cc:420,431,441`

Las URLs Xtream suelen contener usuario y contraseña.

## Hallazgos P2/P3 relevantes

| Hallazgo | Evidencia |
|---|---|
| Errores del proxy no llegan al renderer; `ipcMain.emit` no equivale a `webContents.send` | `src/main/services/stream-proxy.ts:198-206` |
| Config IPC acepta datos sin validación; cualquier campo marca la fuente como configurada | `src/main/ipc/handlers/config.ts:8-11`; `src/main/services/config-service.ts:28-37,81-99` |
| Matches TMDB rechazados se persisten con estado `pending` | `src/renderer/workers/enrichment.worker.ts:173-191`; `openspec/changes/lux-iptv-mvp/specs/enrichment/spec.md:97-109` |
| Captura/inyección de custom headers es parcial | `src/main/services/xtream-client/http.ts:15-25`; `src/main/workers/ingest-worker/persist.ts:13-19`; `src/main/services/stream-proxy/headers.ts:20-38` |
| `media_format` no restringe valores inválidos; el test supuestamente inválido inserta `hls` | `0001_add_http_headers_and_media_format.sql:21-31`; `tests/integration/migration-atomicity.test.ts:135-150` |
| Countdown de próximo episodio se reinicia por callback inline y polling | `NextEpisodeCard.tsx:37-52`; `VideoPlayer.tsx:75-78`; `use-video-player.ts:82-84` |
| Próximo episodio descartado reaparece en el siguiente poll ≥95% | `use-video-player.ts:56-67`; `VideoPlayer.tsx:79` |
| Forward 10 sigue habilitado en contenido live y ejecuta seek | `OsdControls.tsx:175-186`; `use-video-player.ts:122-125` |
| Favoritos visibles pero implementados como `() => undefined` | `DetailPage.tsx:86-90,109-115` |
| OSD muestra `Content Title` y tracks seleccionados no sincronizados | `osd-chrome.tsx:65-68`; `use-video-player.ts:29-32,40-55` |
| Dashboard fabrica `seasonCount: 1` | `DashboardPage.tsx:35-42,181` |
| FPS monitor existe, pero no tiene caller productivo — P3/dead diagnostic | `src/renderer/lib/fps-monitor.ts:23,74,88,105` |

También hay inconsistencias de diseño menores: Back de detalle siempre vuelve Home, activación duplicada en `GroupSeeAll`, mezcla inglés/español y fallbacks de imágenes inconsistentes entre cards y heroes.

## Contradicciones que necesitan decisión humana

Estas no deberían corregirse eligiendo un lado arbitrariamente.

1. **EPG:** una spec exige ocultarlo; planning lo define como flujo F6 y la UI ya lo expone.  
   Evidencia: `renderer-quality/spec.md:65-81`, `CRITERIOS-POR-FLUJO.md:64-68`, `Sidebar.tsx:67-73`.

2. **Settings:** MVP lo exige en sidebar; foundation posterior lo prohíbe temporalmente.  
   Evidencia: `ui-dashboard/spec.md:9-19`, archived `renderer-quality/spec.md:65-81`.

3. **Licensing:** README lo presenta como arquitectura actual; planning y la decisión vigente lo ubican como futuro.  
   Evidencia: `README.md:28-39,84-89`, `PLAN-MAESTRO.md:152-159`.

4. **Estado de player-mpv:** SPEC-HEALTH dice archive pendiente; PLAN-MAESTRO dice archivado.  
   Evidencia: `SPEC-HEALTH.md:12,65-70`, `PLAN-MAESTRO.md:179-181`.

5. **Next episode/resume:** proposal MPV los excluye; archive report dice que fueron entregados.  
   Evidencia: `lux-iptv-player-mpv/proposal.md:20-23`, `archive-report.md:142-143`.

6. **Stack histórico:** MVP todavía menciona `better-sqlite3`, `electronAPI` e IndexedDB para TMDB; el diseño/código posterior eligió sql.js, `luxAPI` y almacenamiento en archivo.

7. **Contratos IPC/DTO:** specs conservan nombres legacy y snake_case; el código actual usa otros canales y camelCase.  
   Evidencia: `desktop-shell/spec.md:41-57`, `catalog-schema/spec.md:30-48,89-97`, `src/shared/types/ipc.ts:114-132,169-189`.

8. **Proxy:** spec exige Electron `net.request`; implementación residual usa Node `http/https`.

9. **Continue Watching:** planning dice que todo va a S7; actualmente películas van a detalle y episodios directo a playback.  
   Evidencia: `PANTALLAS-POR-FLUJO.md:13-20`, `DashboardPage.tsx:26-32`.

10. **Vault:** contrato permite mostrar nombre/tipo; la card también muestra hostname.  
    Evidencia: `source-vault/spec.md:7-10`, `SourceVaultCard.tsx:17-24`.

## Resultados reales de verificación

```text
npm run typecheck
PASS — cuatro proyectos TypeScript, sin diagnósticos.

npm run lint
PASS — 0 errores, 37 warnings no-console.

npm test
PASS — 85/85 archivos, 775/775 tests, 0 fallidos, 0 skips.
Duración: 6.22s.

npm run test:coverage
PASS — 85/85 archivos, 775/775 tests.
Statements: 69.93% (mínimo 65%)
Functions: 59.48% (mínimo 55%)
Lines: 69.93% (mínimo 65%)
Branches: 78.31% (reportado, no gated)

npm run test:e2e
FAIL — exit 1.
2 passed / 10 failed / 1 skipped.
Duración: 17.4s.
```

### Por qué fallan los E2E

- **Nueve fallos son del harness, no del producto:** falta `use.baseURL`. `webServer.url` solamente ubica el servidor; no habilita navegaciones relativas.  
  Evidencia: `playwright.config.ts:10-12,19-22`.

- **Un fallo queda sin resolver:** la ruta de película no muestra `video-player` en 5 segundos. El componente todavía tiene ese test ID, así que no es simplemente una assertion obsoleta.  
  Evidencia: `tests/e2e/routing.spec.ts:76`, `src/renderer/components/organisms/VideoPlayer.tsx:33-43`.

- **Un skip:** prueba dependiente de DLL libmpv real.

Los E2E usan Chromium e IPC mockeado: incluso cuando pasan, **no certifican Electron, Windows, HWND ni reproducción nativa**.

## Plan recomendado

### Fase 1 — Ingesta y persistencia

- [ ] Modelar ingesta como máquina de estados con ownership por worker.
- [ ] Implementar cancelación real y estados terminales distinguibles.
- [ ] Garantizar cierre/flush antes de `DONE`.
- [ ] Impedir que errores de workers viejos afecten jobs nuevos.
- [ ] Definir una política transaccional de refresh por origen.
- [ ] Persistir Xtream IDs y hacer flush de escrituras lazy.

### Fase 2 — Playback y seguridad

- [ ] Exponer eventos nativos error/end y estados al renderer.
- [ ] Conectar aspect ratio con libmpv.
- [ ] Corregir resume de series y rutas de subtítulos.
- [ ] Limpiar headers por reproducción.
- [ ] Redactar URLs, credenciales y headers en logs.
- [ ] Agregar generaciones o ownership a operaciones play/stop.

### Fase 3 — Navegación y UX

- [ ] Restaurar keyboard/TV navigation en producción.
- [ ] Eliminar overlays duplicados y dead-ends de error.
- [ ] Corregir próximo episodio, live seek, favoritos y placeholders de OSD.

### Fase 4 — Verificación y especificaciones

- [ ] Reparar `use.baseURL` y diagnosticar el fallo restante de movie route.
- [ ] Convertir E2E en un gate solamente después de estabilizarlo.
- [ ] Reconciliar specs contradictorias con decisiones humanas.
- [ ] Ejecutar la matriz real Windows/HWND/libmpv antes del release.

## Conclusión

El mayor riesgo no está en una mala función aislada, sino en los límites entre módulos: **UI ↔ preload ↔ orquestador ↔ worker ↔ sql.js ↔ libmpv**.

Atacar esos contratos primero reduce más el riesgo que seguir agregando features. La prioridad recomendada es estabilizar ingesta/persistencia y playback nativo, reparar la evidencia E2E y recién después continuar con mejoras de UX y nuevas capacidades.

## Limitaciones de esta auditoría

- No se ejecutó una certificación real en Windows/HWND/libmpv.
- No se probaron servicios Xtream/TMDB/EPG externos reales.
- Las condiciones de carrera fueron confirmadas estructuralmente, no mediante pruebas de estrés.
- El fallo E2E de movie route requiere diagnóstico runtime adicional.
