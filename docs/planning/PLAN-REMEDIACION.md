# Plan maestro de remediación — Lux IPTV

**Estado:** plan aprobado el 2026-11-26. **No autoriza cambios de código:** cada paquete C00–C18 necesita su propio change de OpenSpec aprobado (regla 14).

## Contexto

La auditoría (`docs/audits/project-audit-2026-11-25.md`) mostró que el proyecto no es entregable: el build está roto, el catálogo puede perderse y varios flujos no pueden funcionar, aunque pasen los 797 tests. Un análisis posterior comparó los 12 flujos y las 9 pantallas contra el código y encontró más faltantes que los que declara `CHECKLIST.md`.

**Objetivo:** Lux Desktop (Windows, F1–F7) instalable y con sus 12 flujos probados en Windows.
**Fuera de alcance (backlog):** perfiles F11, control parental F12, búsqueda global F13, licencias F14, apps F8–F10.

---

## 1. Decisiones

| Tema | Decisión |
|---|---|
| Base de datos | `better-sqlite3` con WAL reemplaza a sql.js |
| Licencias | Se eliminan; se rehacen en F14 |
| Refresh | Refleja al proveedor: quita lo desaparecido solo tras una respuesta completa y válida, en una transacción y con identidad estable |
| Cambio de proveedor | Cualquier cambio de dominio o usuario purga todo, incluido "seguir viendo". Cambiar solo la contraseña conserva todo |
| Teclado | Navegación propia (foco, Tab, flechas, Enter, Esc). Se elimina `react-tv-space-navigation` |
| Orden | Plataforma → video en Windows → datos → sesión del player → producto |
| Guía M3U | XMLTV entra en Lux Desktop |

Siguen vigentes D-2 (se puede mostrar el host), D-8 (EPG central) y D-14 (bandas del OSD).

**Supuestos que se confirman al aprobar la spec correspondiente:**

- No hay usuarios instalados (no se encontraron tags ni releases). Se **borran** `catalog.db`, `config.json` (contraseña en claro), `tmdb.key` y el IndexedDB, sin migrarlos.
- Si una sección llega vacía, o con 200 o más ítems cae más del 50 %, no se borra nada de ese tipo hasta que un segundo refresh lo confirme.
- Se usa el build **LGPL** de libmpv (C03).
- Se quita Drizzle del desktop (C06).
- El requisito de 55 FPS se reemplaza por contadores de frames perdidos de mpv (C02/C11), porque el monitor actual mide Chromium y no el video.
- En las filas, la tarjeta muestra póster y rating; synopsis y fanart van en hero y detalle.

---

## 2. Inventario

### 2.1 CORREGIR

| Área | Qué | Paquete |
|---|---|---|
| Build | `electron` en `dependencies`; preload sin compilar; migraciones sin copiar; `cp` no portable; E2E sin `baseURL`; CI en Node 20 y sin build | C03 |
| Build | Electron 33 fuera de soporte | C03 |
| Video | HWND sin resize ni DPI (88/168 fijos en C++); diálogos y errores tapados por el video | C04 |
| Video | Fullscreen sin botón de salida; Back no sale de fullscreen ni garantiza volver a la lista | C04 |
| Video | Aspect ratio solo CSS; subtítulos externos sin ruta; pista seleccionada confundida entre `aid` e índice | C04 |
| OSD | +10 s activo en live; faltan tooltips; iconos erróneos; deshabilitados sin estilo | C04 |
| Seguridad | `webSecurity: false`; navegación y ventanas sin bloquear; IPC sin validar emisor ni entrada; CSP `unsafe-inline` | C05 |
| Seguridad | Credenciales y cabeceras en logs; `loadfile` sin lista de protocolos; cabeceras mal serializadas y sin limpiar; carga insegura de la DLL | C05 |
| Datos | Dos dueños de la base y sobrescritura al salir; escritura no atómica; episodios y EPG sin persistir; `foreign_keys` perdido; migraciones versionadas por posición | C06 |
| Datos | Contraseña en claro; URLs con credenciales en la base y en el renderer; usuario o contraseña sin codificar en las URLs | C07 |
| Datos | Xtream convertido a M3U: se pierden `stream_id` y tipo; IDs que cambian en cada refresh | C07 |
| Ingesta | Refresh que borra series con respuesta inválida; filas obsoletas en live y películas; fuentes mezcladas | C08 |
| Ingesta | Cancelar sin efecto; timeout total de 15 s; HTML reportado como éxito; errores de autenticación crípticos | C08 |
| Ingesta | Porcentaje ficticio; Refresh oculto tras la primera alta; fuente no guardada si se sale de la pantalla; invalidación por cada PERSIST | C08 |
| Ingesta | Modal que reaparece (introducido por el diff sin commitear) | C00 |
| Series | M3U sin episodios; archivo M3U local roto; clasificador que captura "Vodafone" | C09 |
| Series | Episodios nuevos de Xtream que **nunca aparecen** (solo se hidrata si hay cero); episodios sin extensión ni `direct_source`; metadatos visibles solo en la primera visita | C10 |
| Player | Sin errores ni fin tras abrir; sin reconexión; timeout de apertura que no detiene mpv; carrera en `OpenWaitWorker`; posible bloqueo al hacer zapping | C11 |
| Resume | Se autodestruye mientras pregunta; clave distinta en series; "Dismiss" que reaparece; cuenta atrás que se reinicia | C12 |
| TMDB | Umbral basado en la nota (casi nada pasa); pósters cruzados entre tipos; caché sobrescrita con nulos; caché negativa sin leer; sin `Retry-After` | C13 |
| TMDB | Home y Detail no encolan; la UI no se actualiza; año mal extraído; clave entregada al renderer y cifrada con clave derivable | C13 |
| Listas | `catalog:grouped` carga todo; sin virtualización; "Ungrouped" vacío; tope de 500; series duplicadas en "Ver todo" | C14 |
| Pantallas | "Recientes" ordenados por nombre; "1 season" fijo; Back de Detail a Home; doble navegación; estado vacío de Home mal calculado; grupo erróneo en Live | C14 |
| EPG | Nunca se consulta; Live rechazado con más de 50 canales; guía limitada a 50; consultas en serie; base64 que corrompe títulos | C15 |
| Teclado | No funciona ninguna navegación | C17 |
| Docs | README, CHECKLIST y SPEC-HEALTH contradicen el código | C18 y cada paquete |

### 2.2 AGREGAR

| Qué | Origen | Paquete |
|---|---|---|
| Job de CI en Windows: addon, NSIS y `--smoke-test` de la app empaquetada | F7 | C03 |
| Título real del contenido en el OSD y diálogo nativo de subtítulos | S7, FL-08 | C04 |
| Instancia única y redacción de logs | Seguridad | C05 |
| Identidad estable, fuentes y credenciales con `safeStorage` | Decisión de refresh | C07 |
| Refresh en dos fases (staging y aplicación), informe de cambios, progreso por fases | FL-01, FL-02 | C08 |
| Episodios a partir de nombres M3U y selector de archivo | FL-05, FL-01 | C09 |
| Persistencia de plot, backdrop, géneros y rating de Xtream | S6 | C10 |
| Canal de eventos mpv → app, estado "recuperando" tras 1 s, reconexión live y reintento | S7, FL-03, T-03 | C11 |
| Resume en la base, marca de episodio visto y Continue Watching directo al player | FL-04, FL-05, S1 | C12 |
| Géneros, duración, rating en tarjetas y cambio o borrado de la clave TMDB | FL-06 | C13 |
| Filtro y paginación en "Ver todo", carruseles por categoría, estados vacíos con acción | S8, S1 | C14 |
| Cancelar "Reemplazar fuente" y volver a la tarjeta | S2 | C07 |
| Estado "Sin guía", acceso a la guía desde Live, now/next y guía paginada | S3, S9, FL-07 | C15 |
| Guía XMLTV para M3U | FL-07 | C16 |
| Foco visible y navegación por teclado | Decisión | C17 |
| Avisos de licencias (libmpv) y atribución TMDB | Release | C13, C18 |

### 2.3 ELIMINAR

| Qué | Paquete |
|---|---|
| `src/licensing-api/`, `docker/`, `docker-compose.yml`, `tsconfig.api.json`, alias `@licensing-api`, `shared/types/license.ts`, scripts y variables de entorno, secciones del README; dependencias `fastify`, `@fastify/*`, `bcrypt`, `postgres` (verificar antes `commander`, `dotenv`, `pino`, `pino-pretty`, `tsx`) | C01 |
| `services/media-engine*`, `hls-client.ts`, `PlayerPlaceholder`, `player-product-guards.ts` (conservar su comprobación de preload como test), `hls.js`, `mpegts.js` | C02 |
| Proxy completo (`stream-proxy*`, `hls-rewrite`, IPC `getProxiedUrl`), `fps-monitor.ts`, specs `stream-proxy` y `media-harness` | C02 |
| `luxAPI` falso de `index.html` (pasa a fixtures E2E) | C03 |
| sql.js, `sqljs-adapter.ts`, `sql.js.d.ts`, `flush`/`reload`, `drizzle-orm`, `drizzle-kit`, `schema.ts`, `drizzle.config.ts`, `repo.ts` | C06 |
| `ConfigService` en JSON y `config:saveCredentials` | C07 |
| `M3UEntry` como modelo universal | C07 |
| Browse falso (`/mocked/playlist.m3u`) y campo `file://` | C09 |
| `OpenWaitWorker`, polling de 1 s, opción `reconnect` si el código de retorno confirma que no existe | C11 |
| `renderer/db/playback-resume.ts`, IPC `reportProgress` | C12 |
| Web worker de enriquecimiento, `enrichment-controller`, `tmdb-client` del renderer, IndexedDB, `idb`, `fake-indexeddb`, `tmdb:getKey`, `node-machine-id`, `encryption.ts` | C13 |
| Botón muerto de Favoritos; deduplicación de series al leer | C14, C09 |
| `react-tv-space-navigation`, shim, alias de Vite y mocks | C17 |
| `react-window`, solo si C14 no lo usa | C14 |
| Specs sustituidas `lux-iptv-player`, `lux-iptv-mvp`, `lux-iptv-f2-secure-source` (archivar) | G0 |

---

## 3. Antes de empezar (lo hace una persona)

**Paso 0 — respaldar el trabajo sin commitear.** Crear una rama o copia que **incluya los tres tests sin seguimiento**; un `git stash` simple no los guarda.

**G0 — desbloquear el arnés** (commit solo de proceso). Hoy es imposible commitear casi cualquier corrección:

- `package.json` y el lockfile están en "nunca permitidos" tanto en `.githooks/pre-commit` como en `.opencode/plugins/harness-scope.js`. Propuesta: pasarlos a **protegidos**, permitidos solo cuando la política del paquete los nombre. Cambiar ambos controles a la vez y dejarlo escrito (regla 7), sin `--no-verify`.
- `.env.example` cae en `.env.*`: crear una excepción explícita o editarlo a mano. `.env` y `.env.local` siguen vetados.
- Una `current.yml` por paquete, activada solo con la spec aprobada, con rutas exactas (incluidos borrados, `tests/**`, `openspec/**` y `docs/**` cuando toque).
- Archivar los tres changes viejos para cumplir "una sola spec viva".
- Registrar estas decisiones, el orden y un ADR de la capa de datos.
- El plugin de alcance es de OpenCode: en Claude Code esa disciplina es manual.

**Hasta terminar C08 no uses la app con datos que te importen.** Si ya compartiste logs, cambia la contraseña IPTV.

---

## 4. Hoja de ruta

Orden lineal, un paquete vivo a la vez. **W** = necesita validación en Windows al cerrarlo. Tamaño relativo: S, M o L.

### Fase 0 — Asegurar

**C00 `ingest-lifecycle-closeout`** · S

- Separar `opencode.json`, `.atl/`, `role-separation.js` y `.gentle-ai-default-agent.json` (commit de proceso o descarte, según decida la persona).
- Corregir el modal que reaparece (`IngestProgressHost.tsx`) y commitear las mejoras de estados.
- Documentar que Cancelar sigue roto durante la persistencia hasta C08. No rediseñarlo sobre sql.js.
- *Verifica:* gates y un test que navegue fuera de `/ingest`.

### Fase 1 — Menos superficie, build real y video

**C01 `remove-licensing-api`** · S · requiere G0

- Quitar el override de ESLint y el alias toca controles: dejarlo escrito. Las menciones en `AGENTS.md` y el harness van en un commit de proceso.
- *Verifica:* `rg` sin referencias y gates.

**C02 `remove-dead-playback-stacks`** · M

- Eliminar lo de 2.3, con sus tests y helpers huérfanos. Actualizar las specs `desktop-shell`, `renderer-quality`, `player-core` y el test de CSP; retirar o reescribir las filas con canales IPC que no existen.
- *Verifica:* gates; `/watch` no cambia.

**C03 `platform-and-verifiable-build`** · L · **W**

- **Prueba previa obligatoria:** confirmar que `better-sqlite3` 13.x usa Node-API y que un mismo binario carga en Vitest y en Electron. Lo reportó el agente de planificación a partir de las releases; **no está comprobado**. Plan B: compilarlo desde fuente en CI con builds separados para Node y Electron.
- Electron 45.x (respaldo 44) en `devDependencies`, Node 24 en `.nvmrc`, `engines` y CI. Revisar breaking changes y la compatibilidad de electron-builder.
- Compilar preload y copiar migraciones con un script Node portable. `asarUnpack` para `.node`, `node-gyp` fijado y `NAPI_VERSION`.
- CI Windows: tests → addon con MSVC → libmpv LGPL con SHA-256 verificado y copia propia del artefacto → NSIS → verificar archivos → `--smoke-test` (base en main y worker, addon, DLL, mpv con `vo=null`, `luxAPI` expuesto).
- *Verifica:* CI verde, build desde un checkout limpio e instalación en una máquina limpia.

**C04 `player-video-surface`** · L · **W** · **cierra el checkpoint HWND/OSD**

- Un IPC `setSurface({x,y,width,height,visible})` en píxeles físicos, calculado con `getBoundingClientRect × devicePixelRatio` y actualizado en resize, cambio de DPI y fullscreen. Fuera los 88/168 de C++.
- Ocultar la superficie para resume, error, carga y listas; reducirla para el spinner y la tarjeta de siguiente episodio. Desactivar el input de mpv.
- Controles de la sección 2.1. Reutilizar `OSD_CONTROL_TITLES`, `isLiveRewindEnabled` y `setEmbedVisible` (`shared/player-chrome.ts`).
- Subtítulos con `dialog.showOpenDialog` en main. **Reescribir FA-03:** `File.path` ya no existe desde Electron 32. Aspect con `video-aspect-override` y `panscan`.
- Si crece demasiado, separar los controles en otro paquete.
- *Verifica:* Windows al 100, 125, 150 y 200 %, cambio de monitor, maximizar, fullscreen sobre la barra de tareas, clics en listas, teclado tras hacer clic en el video y subtítulo con ruta no ASCII (FA-17, FA-03).
- *Archivos:* `native/lux-libmpv/src/addon.cc`, `main/player/*`, `main/ipc/handlers/player.ts`, `components/organisms/video-player/*`.

**C05 `security-hardening`** · M · **W** · bloquea cualquier release

- `webSecurity: true`, bloquear `will-navigate` y ventanas nuevas, validar el emisor de cada IPC, Zod en toda entrada, CSP sin `unsafe-inline` en producción y `requestSingleInstanceLock`.
- Antes de `loadfile`: permitir `http(s)`, `rtsp(s)`, `rtmp(s)`, `rtp`, `udp` y `srt`; rechazar `file`, `edl`, `av`, `lavf`, `data`, `memory`, `fd`, UNC y rutas de unidad. Logos solo `http(s)`. Probar además referencias anidadas.
- Cabeceras: `user-agent` y `referrer` como propiedades; el resto con `change-list append`; limpiar antes de cada reproducción; rechazar CR y LF.
- DLL solo por ruta absoluta con `LoadLibraryExW`. mpv con `terminal=no` y logs redactados.
- *Verifica:* tests de URLs rechazadas y redacción; Windows con imágenes, TMDB y HLS reales (FA-18).

### Fase 2 — Datos

**C06 `data-better-sqlite3-wal`** · L · **W**

- Sustituir el adaptador; WAL, `foreign_keys=ON` en cada conexión, `busy_timeout` (worker ~5 s, main ~250 ms) y cierre ordenado en `will-quit`. Migraciones versionadas por el número del nombre.
- La API se parece pero no es idéntica: booleanos, parámetros ausentes, `undefined` y una sentencia por `prepare`.
- Más de 20 archivos de test usan el adaptador: portar el comportamiento antes de borrar.
- *Verifica:* dos conexiones sobre un archivo real sin pérdidas; smoke en Windows.

**C07 `catalog-identity-and-vault`** · L · **W**

- Migración base nueva. `sources` (huella, nombre, host público, secreto cifrado, informe); cada tabla de catálogo con `source_id`, `item_key` y `UNIQUE(source_id,item_key)`. El upsert conserva `id` y `added_at`.
- Huella: Xtream = origin + usuario; M3U remoto = origin + ruta + usuario, sin contraseña ni token; local = ruta. Huella distinta = purga.
- Clave Xtream: `stream_id`, `series_id` o `episode_id`; la URL se construye al reproducir con `buildHonestStreamUrl`.
- Clave M3U: ID extraído si la ruta es de tipo Xtream; si no, hash de la URL canónica sin credenciales ni parámetros volátiles; adopción de la clave antigua solo si la coincidencia por tipo, nombre y grupo es 1:1.
- Modelo `CatalogRecord` discriminado. El renderer deja de recibir `url`, cabeceras y `directSource`.
- `safeStorage` asíncrono; si no hay cifrado disponible, fallar de forma explícita. Borrar los datos antiguos.
- *Verifica:* propiedades de las claves (cambio de contraseña o token, sin secretos) y ningún IPC con credenciales; DPAPI en Windows. Spec: se permite mostrar el host (D-2).

**C08 `ingest-mirror-refresh`** · L

1. Autenticar. `xtreamAuth` hoy acepta `auth: 0`: exigir `auth` y un estado válido.
2. Descargar y validar todas las secciones (2xx, JSON, array, IDs presentes, como máximo 5 % de filas inválidas). M3U exige `#EXTM3U` y detecta truncado. Timeout por inactividad, tope global y tamaño máximo. **Cualquier fallo aborta sin cambios.**
3. Staging en tablas TEMP por lotes, cediendo el event loop para que Cancelar funcione.
4. Aplicar la regla de sección sospechosa.
5. Punto de no retorno con `compareExchange` sobre `Int32Array`; después, Cancelar se deshabilita.
6. Una sola transacción: upsert sin pisar metadatos con nulos, adopción, borrado de ausentes, purga de la fuente anterior, secreto e informe.

- Guardar la fuente desde main aunque la pantalla esté cerrada; invalidar solo en `DONE`; progreso por fases.
- *Verifica:* servidor falso (`auth:0`, 500 en VOD, objeto en vez de array, HTML, truncado, vacío una y dos veces, cancelar en cada fase, worker caído) y 200.000 ítems midiendo el commit y el bloqueo de main. Spec: nueva política de refresh.

**C09 `m3u-series-and-local-file`** · M · **W**

- Patrones `S01E02`, `1x02` y "Temporada N Capítulo M". Clasificar por URL, luego patrón y luego grupo, con límites de palabra. Clave de serie = nombre + grupo. Sin patrón: serie con S1E1.
- Selector nativo en main que guarda la ruta; reutilizar `readLocalM3U` (`services/m3u-client.ts`) validando que sea la ruta elegida, extensión y tamaño.
- *Verifica:* corpus ("1917 (2019)", "1920x1080", "Vodafone") hasta `player:play` de un episodio.

**C10 `xtream-metadata-and-episode-sync`** · M

- Resincronizar episodios cuando cambie `last_modified` (o si no viene), en transacción; una respuesta vacía no borra episodios existentes. Guardar extensión, `direct_source` y metadatos.
- *Verifica:* aparece y desaparece un episodio; la segunda visita sin red muestra los metadatos.

### Fase 3 — Reproducción

**C11 `player-session-events`** · L · **W**

- `ThreadSafeFunction`; eventos de inicio, carga, fin y apagado; observar pausa por caché, posición, duración y pistas. Cada evento con `playbackId`.
- Estados `opening → playing ⇄ recovering → ended | error`. Más de 1 s en caché: recuperando; más de 15 s: recargar. Live: reintentos a 1, 2, 4, 8 y 15 s. VOD: retomar la posición; un EOF antes del 95 % es error.
- Timeout de apertura en TypeScript con `stop`; `stop` sin recrear el handle; revisar todos los códigos de retorno. Error con reintento usando `reportError`.
- *Verifica:* máquina de estados con reloj falso; addon con libmpv real en CI; Windows: cortar red, zapping rápido, cerrar durante la apertura, HEVC y AC3 (T-03).

**C12 `playback-resume`** · M · **W**

- Tabla `playback_position` por `(source_id, tipo, item_key)`, escrita por main. Huérfanos recuperables 90 días.
- Preguntar **antes** de cargar, usar `start=` y no guardar mientras se pregunta. 95 % = visto. "Dismiss" persiste. Continue Watching abre el player.
- *Verifica:* salir sin elegir no pisa el progreso; sobrevive a un refresh; FA-09.

### Fase 4 — Producto

**C13 `tmdb-pipeline-in-main`** · L · **W**

- `tmdb_cache` por contenido (tipo, título normalizado, año), en SQLite y gestionada por main.
- Match por título y año, **nunca por la nota**; priorizar el ID del proveedor si existe. Cola deduplicada con concurrencia limitada, `Retry-After`, caché negativa con expiración y errores que no sobrescriben. Priorizar lo visible, incluidos Home y Detail.
- Portar y reutilizar mapas de géneros (`enrichment-merge.ts`), preprocesador y cola; reutilizar `useClearTmdbKey`.
- *Verifica:* corpus de títulos, 429, sin red y 401; PA-06 y FA-08.

**C14 `catalog-browse-and-screens`** · L

- `catalog:grouped` limitado en SQL (`ROW_NUMBER`), grupos incrementales y filas virtualizadas.
- "Ver todo": filtro dentro de la categoría (no es F13) y paginación con los `search` y `offset` existentes; identificador propio para "Sin grupo".
- Resto de pantallas según 2.1 y 2.2; reutilizar `useCatalogGroups`, `ContentCarousel` y `useHasSource`.
- Pedido del usuario al probar el instalador (2026-11-30):
  - Lista de categorías en texto para navegar en Vivo, Películas y Series.
  - Las tarjetas de canal se superponen: `CategoryRow` les reserva como máximo 180 px y `ChannelCard` mide 224.
  - Un solo modo de desplazamiento: Inicio usa `ContentCarousel` (barra de desplazamiento) y las otras pantallas `CategoryRow` (flechas al pasar el mouse).
- *Verifica:* fixture grande con presupuestos de tiempo y nodos del DOM.

**C15 `epg-xtream-now-next`** · M · **W**

- Pedir lo visible en lotes de hasta 50, concurrencia de 4 a 6, TTL y caché negativa. Guía paginada, estado "Sin guía" y zap. Decodificar base64 solo donde corresponde.
- *Verifica:* de la ingesta al now/next sin insertar IDs a mano; proveedor real (FA-11, FA-12). Spec: EPG visible en el menú.

**C16 `epg-xmltv-m3u`** · M/L · **W**

- Nuevo, sin diseño técnico todavía. Mínimo: leer `url-tvg`/`x-tvg-url`, descargar con límites (incluido gzip), analizar en streaming en el worker, emparejar por `tvg-id`, zonas horarias, reemplazo transaccional y poda de programas vencidos. Misma interfaz now/next de C15.
- Un analizador XML nuevo es una dependencia que debe aprobar la spec; sin entidades externas.
- *Verifica:* XMLTV grande, comprimido, corrupto y con husos distintos.

**C17 `desktop-keyboard-navigation`** · M · **W**

- `Focusable` como elemento nativo, foco visible, roving tabindex en filas y grillas virtualizadas, Enter, Esc, foco atrapado y restaurado en diálogos, flechas en SeekBar.
- *Verifica:* eventos de teclado y Playwright; foco con el video activo.

**C18 `windows-release-qualification`** · M · **W**

- README, avisos de licencia, CHECKLIST y SPEC-HEALTH actualizados con evidencia.
- NSIS en máquina limpia (incluido un usuario con caracteres no ASCII); 12 flujos con Xtream y M3U reales; repetir FA-03, 08, 09, 11, 12, 13, 17, 18 y PA-06.
- Quien implementa no firma (regla 6). Lo no probado en Windows queda PARCIAL.

---

## 5. Verificación (todos los paquetes)

1. `npm run typecheck`, `npm run lint`, `npm test` y `npm run test:coverage` en verde, con las salidas pegadas.
2. Sin `any` y sin archivos de más de 300 líneas.
3. La cobertura no baja respecto del paquete anterior. Al borrar código sin tests, el porcentaje **sube** (estimado: de 71,66 % a cerca de 77 % tras C02): registrar la nueva base y no dejar que oculte código nuevo sin probar.
4. Desde C03, CI compila y hace smoke en Windows.
5. **Linux no firma Windows** (regla 8). Linux valida datos, ingesta, claves, parseo, matching, estados y lógica de UI. HWND, DPI, foco, fullscreen, `hwdec`, audio, red real, DPAPI, diálogos y NSIS solo se validan en Windows, al cerrar cada paquete **W**.
6. Cada paquete lleva sus cambios de spec y solo las dependencias npm que la spec apruebe.

## 6. Riesgos

| Riesgo | Mitigación |
|---|---|
| Sin equipo Windows disponible, la cola se frena | Definir quién valida y con qué equipo desde C03 |
| El HWND con Electron 45 y GPU apagada se comporta distinto, o destruir mpv bloquea la UI | Probar en C03 y C04; respaldo Electron 44; sacar la destrucción del hilo de UI |
| `better-sqlite3` 13 es reciente o la premisa falla | Prueba previa en C03 y plan B antes de C06 |
| La identidad M3U es heurística | El informe de refresh cuenta altas, bajas y adopciones |
| Un proveedor cambia de dominio y se pierde "seguir viendo" | Decisión aceptada; avisar en la UI antes de reemplazar |
| La regla de sección sospechosa retiene contenido ya retirado | Se muestra como aviso y se aplica en el siguiente refresh |
| El commit grande puede congelar escrituras de main | Medir en C08 y encolar las escrituras |
| El build LGPL de libmpv no cubre algún formato | Validar T-03 y fijar el artefacto exacto |
| C07, C08, C11 y C13 son grandes | Dividirlos en PR dentro de una sola spec viva |
