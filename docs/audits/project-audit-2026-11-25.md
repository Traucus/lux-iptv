# Auditoría Lux IPTV — 2026-11-25

**Árbol auditado:** `feat/lux-iptv-player-mpv` en `834ba98`, más los cambios de ingesta sin commitear.
**Método:** gates ejecutados, lectura de código, cuatro revisores independientes (ingesta, datos/proxy, renderer, player) que tenían la instrucción de no leer `docs/audits/`, y verificación posterior de los hallazgos principales.
**No se tocó código de producto.** Solo `todo.md` y este informe.

## Cómo leer la evidencia

| Marca | Significado |
|---|---|
| ✔ | Lo comprobé yo leyendo el código o la salida del comando. |
| ◐ | Lo trazó un revisor en el código. No lo re-verifiqué. |
| ? | Plausible: depende de runtime, de Windows o de un tercero. |

Ningún hallazgo se reprodujo ejecutando la app. ✔ significa "trazado en código", no "reproducido".

## Veredicto

El proyecto **hoy no es entregable**. No se arregla corrigiendo bugs sueltos:

1. El script de build no puede producir un instalador correcto.
2. El catálogo puede perderse porque dos copias en memoria escriben el mismo archivo.
3. Varios flujos visibles no pueden funcionar en producción: series M3U, EPG, archivo M3U local, teclado/TV y licencias.

Lo rescatable: TypeScript estricto, capas controladas por ESLint, `contextIsolation` y `sandbox` activos, Zod en parte del IPC, consultas SQL parametrizadas en lo que se leyó, y ningún secreto detectado por los patrones usados.

## Gates

```text
npm run typecheck          exit 0
npm run lint               exit 0   (0 errores, 37 warnings no-console)
npm test                   88/88 archivos, 797/797 tests
npx vitest run --coverage  statements/lines 71.66 · functions 62.88 · branches 78.58
```

No ejecuté `npm run build` ni `npm run test:e2e` (fuera de los comandos permitidos), ni `npm audit`.

Con 0 % de cobertura: `licensing-api`, `enrichment.worker.ts`, `playback-resume.ts`, `main/index.ts`, `tv-space-nav-shim.ts`. `tmdb-client.ts` también está en 0 %. Varios de los fallos de abajo viven ahí o en las fronteras entre módulos, donde los tests usan mocks.

## Causas raíz

| # | Causa | Qué provoca |
|---|---|---|
| R1 | **La base tiene dos dueños.** sql.js es una copia en memoria. Main y el worker tienen cada uno la suya y reescriben el archivo entero. | Catálogo pisado, escrituras perdidas, IDs reutilizados, archivo truncable. |
| R2 | **`M3UEntry` es el modelo universal.** Xtream se convierte a forma M3U y pierde `stream_id` y el tipo de contenido; `persist.ts` guarda `xtreamId: null` y vuelve a adivinar el tipo. | EPG muerto, contenido mal clasificado, series dependientes de parsear la URL. |
| R3 | **No hay identidad estable.** Resume y enriquecimiento usan el autoincrement local; la identidad de fila es una URL que incluye credenciales. | Pósters cruzados, resume perdido o aplicado a otro contenido, duplicados al cambiar la contraseña. |
| R4 | **Nada prueba las fronteras reales.** No hay build en CI y el IPC, el worker, el shim y libmpv se prueban con dobles o no se prueban. | 797 tests verdes con flujos rotos. |
| R5 | **Hay stacks paralelos y esqueletos.** Motor Chromium/hls.js sin uso, proxy que arranca sin uso, licencias sin implementar. | Superficie de ataque, mantenimiento y confusión sobre cuál es el producto. |

---

## P0 — Bloqueantes

### P0-1. El build de producción está roto ✔

- `electron` está en `dependencies`. La versión instalada de electron-builder rechaza eso (`app-builder-lib/out/util/packageMetadata.js:92-99`); la excepción por variable de entorno que hay ahí solo cubre `electron-builder`.
- `build:main` (`package.json:20`) no compila el preload ni copia las migraciones `.sql`. En un checkout limpio, `loadMigrations` fallaría y la app saldría con `app.exit(1)`.
- Con un `dist/` viejo es peor: el que hay ahora solo tiene las migraciones 0000 y 0001, frente a 0000–0004 en `src`.
- `src/renderer/index.html` instala un **`luxAPI` falso** si no existe el real, y ese bloque va en el HTML de producción. Si el preload falla, la app no muestra el error: responde `DONE` con un catálogo vacío. Además el mock está incompleto (sin `play` ni `stop`) ◐.
- `?` `build:main` usa `cp`, que no existe en el `cmd.exe` que npm usa por defecto en Windows, la plataforma objetivo.
- `extraResources` depende de `vendor/libmpv` (ignorado por git y ausente aquí) y de un `.node` que `npm run build` no compila.

### P0-2. El catálogo recién ingerido se puede sobrescribir ✔

- `sqljs-adapter.ts:81-89`: `flush()` exporta toda la copia en memoria y `close()` siempre hace `flush()`.
- `main/index.ts:136-139`: al salir, main hace `close()`, aunque no tenga cambios propios.
- `ingest-orchestrator.ts`: main recarga en PERSIST (cada 2 s como máximo), DONE y CANCELLED, pero **no en ERROR** (`markFailed`).
- Escenario: Xtream guarda live y falla en VOD. Main conserva la copia anterior y al cerrar la escribe encima.
- Primer arranque: main migra sin `flush`, así que el archivo no existe todavía. El primer `reload()` puede llegar antes del primer `flush` del worker y dejar a main con una base **sin tablas** (`no such table`).
- `before-quit` es `async` y Electron no lo espera (`?` si el `close` llega a ejecutarse; en ambos casos el comportamiento no está controlado).
- `writeFileSync` va directo sobre `catalog.db`, sin temporal ni rename. No hay `requestSingleInstanceLock`. Un corte a media escritura puede corromper la base y dejar la app saliendo en cada arranque `?`.

### P0-3. Un refresh puede borrar todas las series y reportar éxito ✔

- `xtream-client/catalogs.ts:157-158`: cualquier respuesta que no sea array se convierte en `[]`.
- `pipeline.ts:185-188`: `DELETE FROM episodes`, `DELETE FROM series`, inserta cero filas y hace flush.
- Un HTTP 200 con `{"user_info":{"auth":0}}` basta. No hay transacción ni validación previa.
- Live y VOD tienen el problema opuesto: solo upsert, así que lo que el proveedor elimina nunca desaparece, y al cambiar de proveedor se mezclan catálogos.

### P0-4. Las series de una fuente M3U no se pueden reproducir ✔

- `persist.ts:129-145` guarda cada entrada de serie en `series` y nunca crea `episodes`.
- El único `INSERT INTO episodes` productivo es la hidratación Xtream (`ipc/handlers/catalog/series.ts:54`).
- `PlayerPage.tsx` lanza `Series has no episodes`. La URL reproducible no se usa.

### P0-5. El EPG remoto nunca se consulta ✔

- `persist.ts:97,114,132,149`: `xtreamId: null` para todo, también para Xtream.
- `ipc/handlers/epg.ts:76-80` exige `xtream_id > 0`. No encontré XMLTV ni otra fuente.
- El test inserta el ID a mano y por eso pasa ◐.
- Al arreglarlo aparecerán dos problemas latentes ◐: Live pide más de 50 IDs y el esquema rechaza la petición entera, y main consulta los canales en serie.

### P0-6. El archivo M3U local no funciona

- La UI genera `file://`, pero el validador solo acepta HTTP(S) ◐.
- `readLocalM3U` no tiene llamadores y el pipeline solo usa `fetchM3U` ✔.
- El botón Browse escribe **`/mocked/playlist.m3u` en producción** (`CredentialsForm.tsx:176-178`) ✔.

### P0-7. Los flujos básicos de reproducción fallan

- **El resume se autodestruye** ✔: la reproducción empieza en 0 y el diálogo aparece después, sin pausar. El polling de 1 s alimenta el guardado. Salir sin elegir puede reemplazar el minuto 50 por una posición cercana a 0.
- **Resume de series** ✔: en `/watch/series/:id` lee `episode:<seriesId>` y escribe `episode:<episodeId>`.
- **Sin errores ni fin tras abrir** ✔ en JS, ◐ en C++: `onError` y `onEnded` nunca se invocan. Un canal que se cae queda en negro con estado "reproduciendo".
- **El HWND puede tapar diálogos y errores** ◐`?`: ocupa el centro salvo 88 px arriba y 168 px abajo. `ResumeDialog` y la UI de error se dibujan ahí sin ocultarlo.

---

## P1 — Seguridad

| ID | Hallazgo | Ev. |
|---|---|---|
| S1 | `webSecurity: false` (`main/index.ts:57`). No encontré `will-navigate`, `setWindowOpenHandler` ni validación del emisor IPC. La CSP permite `script-src 'unsafe-inline'`. | ✔ |
| S2 | Credenciales en logs: `pipeline.ts:137,163`, `ipc/handlers/ingest.ts:30`, `addon.cc:420,441` (cabeceras con Cookie y URL). `addon.cc:379-387` deja los logs verbosos de mpv activados ◐. Las URLs Xtream llevan usuario y contraseña. | ✔ |
| S3 | La contraseña IPTV se guarda **en claro** en `config.json`. `config:saveCredentials` no valida la entrada. | ✔ |
| S4 | `catalog.db` guarda las credenciales dentro de las URLs y esas URLs llegan al renderer. | ◐ |
| S5 | La clave TMDB se cifra con una clave derivable (machine-id + salt fijo) y `tmdb:getKey` la entrega en claro. Usar `safeStorage`. | ✔ |
| S6 | El proxy local arranca siempre (`main/index.ts:109`) y el renderer no lo usa ✔. Sin token ni control de `Host`/`Origin`: un proceso local puede consumir `/proxy/live/N` con las credenciales guardadas ◐. | ✔◐ |
| S7 | El proxy sigue redirecciones a loopback o LAN y reenvía Cookie y otras cabeceras a otro origen. | ◐ |
| S8 | Las URLs de la lista llegan a `loadfile` sin lista de protocolos: `file://`, `edl://`, `av://`, rutas UNC (posible fuga de hash NTLM en Windows). No se demostró ejecución de código. | ◐`?` |
| S9 | `player:addSubtitle` acepta cualquier cadena. | ◐ |
| S10 | Electron 33.4.11 está fuera de soporte (según mi conocimiento; no consulté el calendario ni corrí `npm audit`). | `?` |

S1 y S8 se agravan entre sí con S10: la app consume listas no confiables.

## P1 — Datos e ingesta

- **Cancel no funciona durante la persistencia** ✔: `persistBatches` es síncrono, así que el worker no puede recibir `CANCEL` dentro del bucle. El parseo M3U también es síncrono ◐.
- **Las escrituras lazy de main no se persisten** ✔: no hay ningún `flush()` para episodios hidratados ni EPG. Un `reload()` las borra y los IDs de episodio pueden reasignarse ◐, con el resume apuntando a otro episodio.
- **`foreign_keys` se pierde** ✔: `export()` de sql.js cierra y reabre la conexión, y `reload()` crea otra. Ninguno vuelve a activar el PRAGMA.
- **El tipo que informa Xtream se descarta** ✔: se reclasifica por heurística. Con `direct_source`, una película puede terminar en Live ◐. Patrones como `/vod/` capturan "Vodafone TV" ◐.
- **Timeout total de 15 s** que incluye la descarga completa: las listas grandes fallan siempre en redes lentas ◐.
- **Éxito con basura**: un HTML con 200 produce 0 entradas y `DONE` ◐.
- **Migraciones versionadas por posición del archivo**: insertar o borrar un `.sql` desplaza las versiones ◐.

## P1 — Rendimiento

- `catalog:grouped` hace `SELECT *` sin límite por cada grupo en el proceso main y recorta en JS ✔.
- Movies, Series y Live montan todos los grupos sin virtualización ◐. Con 300 grupos: hasta 6.000 tarjetas, 6.000 lecturas de IndexedDB y 6.000 peticiones TMDB encoladas.
- La ingesta emite PERSIST cada 100 filas, invalida queries, recarga la base cada 2 s e inserta sin transacción por lote ◐.
- El impacto con 50k–500k entradas no está medido `?`.

## P1 — Player

- El selector de aspect ratio solo cambia CSS de un `div`; no llega a mpv ✔.
- Los subtítulos externos usan `File.path` (eliminado en Electron 32) y caen al nombre sin ruta ✔. El fallo se reporta como éxito ◐.
- "Dismiss" del siguiente episodio reaparece en el siguiente poll con posición ≥ 95 % ✔. La cuenta atrás puede reiniciarse `?`.
- `http-header-fields` se une con `\r\n` ✔, pero mpv separa por comas: un User-Agent con `(KHTML, like Gecko)` puede romper la petición ◐`?`.
- Las cabeceras no se limpian si la siguiente reproducción no trae ninguna. Hoy lo tapa `stop()`, que recrea el handle ◐.
- **DPI y resize** ◐`?`: C++ resta 88/168 px **físicos** y el CSS usa px lógicos. Al 150 % el video taparía parte de las barras, incluido el seek. No hay manejo de resize ni fullscreen. **Conviene validar el checkpoint HWND/OSD pendiente al 100 % y al 150 %.**
- Al vencer el timeout de apertura (32 s), mpv no se detiene y puede arrancar después con la UI en error ◐.
- Posible congelamiento al hacer zapping por teardown síncrono en el hilo main ◐`?`.
- Fullscreen solo se puede activar; se sale únicamente con Escape y "Back" no lo restaura ◐.
- La pista seleccionada se confunde entre `aid` e índice ◐.

## P1 — UI y TMDB

- **No hay navegación por teclado ni control remoto** ✔. El alias de `vite.config.ts` es incondicional y el shim solo conecta `onClick`. El comentario que dice que producción usa la librería real es falso. `data-focused` no se asigna y el outline está desactivado.
- **Enriquecimiento cruzado** ✔: la clave es `String(id)` y los IDs son por tabla. Película 5, serie 5 y canal 5 comparten registro.
- La "confianza" del match es la nota de TMDB, no la coincidencia del título, con umbral 0.85 ◐.
- El worker reencola todo, sobrescribe la caché con nulos antes de consultar y no respeta `Retry-After` ◐. Sin red puede borrar pósters ya obtenidos.
- La UI no se invalida al terminar un enriquecimiento y Home no encola nada ◐.
- "Ver todo" en `Ungrouped` filtra literalmente ese texto y sale vacío ✔ (main) ◐ (renderer).
- "Ver todo" corta en 500, TV Guide en 50 y no hay buscador ◐.
- Home presenta como "Recent" lo ordenado por nombre y muestra "1 season" fijo ◐.

## P1 — Licencias: no funcionan ✔

| Problema | Evidencia |
|---|---|
| Activar una licencia válida devuelve 501 | `routes/activate.ts:58` |
| La CLI crea licencias `pending`; no hay camino a `active`, así que `validate` las rechaza | `cli/index.ts`, `routes/validate.ts` |
| Crear, editar y borrar por admin devuelven 501 | `admin/routes.ts:66,78,90` |
| El código lee `ADMIN_USERNAME/ADMIN_PASSWORD`; `.env.example` define `LICENSE_ADMIN_USER/PASS` | `admin/auth.ts:25-26` |
| `dotenv.config()` carga `.env`, no `.env.local` | `server.ts:9`, `db/index.ts:6` |
| `init.sql` otorga permisos a `lux_user`/`lux_iptv`; compose crea por defecto `iptv`/`iptv_licensing` (no ejecutado) | `docker/init.sql:8-15` |
| `drizzle.config.ts` apunta al esquema **SQLite** del desktop; no hay migración Postgres para `licenses` | `drizzle.config.ts` |
| La app de escritorio no llama a la API | búsqueda en `src` |

La comparación de la contraseña admin no es de tiempo constante y no hay rate limit. El admin falla cerrado si la variable no existe. El README presenta las licencias como parte del producto.

## P2 y deuda

- Favoritos es un botón muerto; Back de Detail va siempre a Home; "Ver todo" navega dos veces ◐.
- La clave TMDB no se puede reemplazar desde la UI ◐.
- El proxy cachea errores 401/403/404 de manifiestos y luego los sirve como 200 ◐ (latente, porque no se usa).
- El servicio EPG puede decodificar texto plano como base64 ◐.
- El año se extrae mal en títulos como "1917 (2019)" ◐.
- **Código sin uso productivo** ◐: `services/media-engine*`, `hls-client.ts` (~900 líneas), `PlayerPlaceholder`, `player-product-guards.ts`; el proxy (~700 líneas) arranca sin consumidor.
- **Dependencias** ✔: sin imports encontrados para `bcrypt`, `@fastify/static` y `pino` (verificar uso indirecto de `pino` antes de quitarlo). Las del backend están en `dependencies` de la app de escritorio.
- E2E: sigue sin `use.baseURL` en `playwright.config.ts` ✔. CI no corre E2E ni build.
- README desactualizado frente a `SPEC-HEALTH.md`: Chromium/licencias en vez de libmpv.

---

## Cambios de ingesta sin commitear

**Mejoran** (según el código): `DONE`/`CANCELLED` se emiten después del flush del worker, un worker viejo ya no afecta al job nuevo y un crash publica estado terminal.

**No commitearlos como "ciclo de vida arreglado":**

1. Cancel sigue sin funcionar durante la persistencia (se puede terminar en `DONE` y guardar credenciales). Respecto del comportamiento anterior, cerrar el overlay ya no evita ese guardado ◐.
2. El diff introduce un modal `ERROR`/`CANCELLED` que reaparece al salir de `/ingest` (`IngestProgressHost.tsx:79-86`) ◐.
3. El "flush antes de DONE" no resuelve P0-2.
4. Los tests nuevos cancelan en el mismo hilo o con workers falsos; no cubren el caso 1 ni dos copias de la base ◐.

El revisor no vio rutas nuevas de pérdida de datos introducidas por el diff.

### Gobernanza ✔

- `.githooks` está activo y `current.yml` **no permite `src/**` ni `tests/**`**: estos cambios no se pueden commitear sin que una persona cambie la política.
- No identifiqué un change de OpenSpec vivo dedicado a este trabajo (regla 14). `lux-iptv-mvp` menciona cancelación, pero `SPEC-HEALTH.md` lo marca como histórico.
- El árbol mezcla producto con proceso (`opencode.json`, `.atl/`, un plugin nuevo), contra la regla 1.
- Hay unas 900 líneas añadidas en archivos ya versionados, más tres archivos de test nuevos, solo en el disco local. **Riesgo de pérdida.**

---

## Estado de los 15 P1 de la auditoría 2026-11-01

| # | Hallazgo | Hoy |
|---|---|---|
| 1 | M3U local | **Vivo** |
| 2 | Cancelar se reporta como éxito | **Parcial** |
| 3 | Crash sin estado terminal | Corregido en el diff (queda el bug del modal) |
| 4 | DONE antes del flush | Corregido en el diff, solo del lado worker |
| 5 | Error viejo mata job nuevo | Corregido en el diff |
| 6 | Políticas de refresh | **Vivo** (sube a P0) |
| 7 | EPG desconectado | **Vivo** |
| 8 | Escrituras lazy perdidas | **Vivo** |
| 9 | Resume de series | **Vivo** |
| 10 | Aspect ratio | **Vivo** |
| 11 | Sin errores post-inicio | **Vivo** |
| 12 | Teclado/TV | **Vivo** |
| 13 | Subtítulos externos | **Vivo** |
| 14 | Fuga de headers | **Vivo**, latente |
| 15 | Credenciales en logs | **Vivo** |

Esa auditoría no registraba P0 y, en lo que he contrastado, no incluía: build roto, mock en producción, `webSecurity: false`, sobrescritura del catálogo al salir, borrado de series con respuesta inválida, series M3U irreproducibles, autodestrucción del resume, colisión de IDs en TMDB, contraseña en claro ni el estado de licencias.

---

## Plan recomendado

Cada fase de producto necesita su change de OpenSpec aprobado.

### Fase 0 — Asegurar el trabajo (decisión humana)
- Separar proceso de producto y resguardar el diff de ingesta en una rama.
- Corregir cancel y el modal antes de darlo por cerrado.
- Actualizar `current.yml` por la vía que define el harness.
- No usar con datos que importen hasta resolver P0-2 y P0-3.

### Fase 1 — Cortar riesgo (cambios chicos)
- No arrancar el proxy.
- Quitar el mock de `index.html` y después `unsafe-inline` si el build lo permite.
- `webSecurity: true` (probar TMDB e imágenes) y bloquear navegación y ventanas nuevas.
- Redactar logs.
- Lista de protocolos permitidos antes de `loadfile`.
- Validar la respuesta de Xtream antes de borrar y reemplazar en una transacción.

### Fase 2 — Build verificable
- Mover `electron` a `devDependencies`; compilar preload y copiar migraciones de forma multiplataforma.
- Añadir a CI la compilación sin empaquetar y comprobar que existen los artefactos; empaquetar en un runner Windows.
- Planificar la actualización de Electron junto con la recompilación del addon.

### Fase 3 — Capa de datos (el cambio de arquitectura)
- **Un solo dueño de la base.** Mi recomendación es `better-sqlite3` con WAL: ya hay que compilar un addon nativo para Windows, y desaparecen el export completo y el `reload()`. Alternativa de transición: el worker solo descarga y parsea, y main es el único que escribe, de forma atómica; esta no resuelve el costo del export en listas grandes. Registrar la decisión en un ADR.
- DTO propio por origen, con `providerId` y tipo de contenido.
- Identidad estable `(sourceId, tipo, providerId)` para resume, TMDB y favoritos.
- Refresh transaccional con una política explícita de borrado.
- Credenciales con `safeStorage` y URLs construidas al reproducir.

### Fase 4 — Player (milestone actual)
- Canal de eventos nativo → JS (error, fin, pistas).
- Resume: preguntar antes de reproducir y no guardar mientras se pregunta.
- Geometría del HWND calculada desde el renderer, con DPI y resize.
- Aspect ratio, subtítulos, cabeceras y cancelación de apertura.

### Fase 5 — Producto
- Paginación, virtualización y búsqueda.
- Series M3U agrupadas en episodios; EPG.
- Rediseño del pipeline TMDB; navegación por teclado.
- Decidir sobre licencias: implementarlas o sacarlas del repo y del README. Sugiero sacarlas hasta estabilizar el desktop.
- Borrar el stack hls.js/mpegts y el proxy.

El orden de las fases 3 y 4 depende del milestone vigente ("Stabilize the desktop player"). Si se mantiene la prioridad en el player, P0-2 y P0-3 deberían entrar igualmente antes, porque son pérdida de datos.

## Limitaciones

- Auditoría estática. No se ejecutó la app, el build, el empaquetado, los E2E, Docker ni `npm audit`.
- Linux: nada de Windows, HWND, DPI ni libmpv está certificado.
- No se probaron Xtream, TMDB ni EPG reales.
- No se auditó el contenido de `.env.local` (solo nombres de variables). La búsqueda de secretos cubrió patrones concretos de claves y excluyó ese archivo, dependencias y salidas de build; no equivale a certificar que no haya secretos.
- No se revisaron en profundidad `opencode.json`, los plugins del agente ni todos los tests.
