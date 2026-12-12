# Current work — 2026-10-02

Continuity note only. This file is not an implementation plan and does not authorize product changes.

## Active milestone

Stabilize the desktop player.

FA-17 is not the milestone. The Windows checklist is supporting validation work. It does not redefine the milestone.

## Current checkpoint

Windows HWND / OSD interaction.

This checkpoint is not complete. Windows validation has not passed.

## Already confirmed

- The active milestone is "Stabilize the desktop player."
- HNR-001, HNR-002, HNR-003, and HNR-005 are complete.
- Remote-aligned HEAD when this note was written: `40693cab460824a68cff5bc2811c7d9a615629a5`.

## Unverified

- Windows HWND / OSD interaction, including whether OSD lists can be selected on Windows.
- Vitest and jsdom do not prove Windows clickability.

## Governance constraints

- This note does not authorize product-code writes.
- Product-code changes still require an approved OpenSpec change before implementation.
- This note does not authorize adding product paths to `.harness/policies/current.yml`.
- This note does not authorize rebuilding or modifying libmpv.
- This note does not authorize new features.

## Next human decision

A person must validate the Windows HWND / OSD interaction. Until that result is recorded, the checkpoint stays open. Do not treat this file as permission to implement.

---

# Auditoría 2026-11-25 (solo lectura sobre producto)

No cambia el milestone ni el checkpoint de arriba. No autoriza cambios de producto.

- [x] 1. Gates: typecheck, lint, test, cobertura
- [x] 2. Build y empaquetado (revisión estática; no se ejecutó `npm run build`)
- [x] 3. Seguridad: Electron, IPC, secretos, licensing (el proxy va en el paso 4)
- [x] 4. Revisión por área (main/datos, renderer, player nativo, licensing, diff sin commitear)
- [x] 5. Verificar hallazgos principales y revisar vigencia de la auditoría 2026-11-01
- [x] 6. Informe en `docs/audits/project-audit-2026-11-25.md`

---

# G0 — Arnés y CI local (aprobado el 2026-11-30)

Aprobación: el usuario respondió "no respaldemos, sigamos adelante" a la propuesta recomendada (CI local, 1A, 2A, 3A, 5A, 6A). Sin respaldo por decisión suya. El push queda para el cierre de la fase.

- [x] G0.1 Política `harness-v2.6-g0`
- [x] G0.2 `pre-commit` y `harness-scope.js`: rutas protegidas
- [x] G0.3 CI local: `scripts/ci-local.sh`, `.githooks/pre-push`, `.gitignore`
- [x] G0.4 Decisiones en `docs/harness/README.md`, `AGENTS.md` y documento de G0
- [x] G0.5 Archivar los tres changes antiguos
- [x] G0.6 Probar los casos del hook en un repo desechable (6 de 6)
- [x] G0.7 CI local ejecutado sobre `834ba98` (1ª corrida roja por `useClearTmdbKey`, 2ª y 3ª verdes) y `harness-ci.yml` borrado
- [x] G0.8 Revisión por un agente que no implementó. Hallazgos: B1 (renombrados) y menores M1–M5, D1–D4
  - [x] Corregir B1, M4, M5, D1–D4. M1–M3 ya existían y quedan reportados sin cambiar
  - [x] Probar renombrado y borrado en el repo desechable (ambos rechazados)
  - [x] Segunda pasada del revisor: sin bloqueantes
- [x] G0.9 Gates y commit local `22069ec`; CI local verde sobre ese commit

---

# C00 — ingest-lifecycle-closeout (aprobado el 2026-11-30)

- [x] C00.1 Activar política y marcar la spec como aprobada
- [x] C00.2 Tests que fallan para el modal que reaparece (3 fallaron, 1 de control pasó)
- [x] C00.3 Corregir `IngestProgressHost.tsx` (12 de 12)
- [x] C00.4 Estabilizar el test de `useClearTmdbKey`: causa reproducida con espera forzada (falla antes, pasa después); 1/40 antes, 0/40 después
- [x] C00.5 Gates y cobertura: 803 tests; líneas 72,36 %, funciones 63,26 % (se agregaron 2 tests: flujo Xtream y error del proveedor)
- [x] C00.6 Revisión independiente del diff completo. Hallazgos: 1 bloqueante (intento ajeno invisible en `/ingest`), 3 menores (tests del aborto, timer de DONE, credenciales en el texto de error)
  - [x] Tests que fallan
  - [x] Corrección: propiedad del intento, filtro por `jobId`, timer, texto de error sin secretos
  - [x] Tests del aborto que fallen si se quita la señal
  - [x] Actualizar spec y política (819 tests, cobertura sobre la base)
  - [x] Segunda pasada sin bloqueantes; corregidos además B, C y D de esa pasada
- [x] C00.7 Commit `518e317` y CI local verde sobre ese commit

---

# Cierre de fase 0 y arranque de fase 1 (autorizado el 2026-11-30)

Autorización: "Repo privado, haz push. Autorizo la fase 1. Corrige las tres debilidades."

- [ ] P0.1 Push de la fase 0: **bloqueado** por el control automático de Claude Code. Lo ejecuta el usuario o agrega el permiso. No se busca otra vía
- [x] P0.2 Debilidades del arnés M1–M3 (commit de proceso)
  - [x] Corregir `pre-commit` (política desde el índice, nombres no ASCII) y `harness-scope.js` (`Move to`)
  - [x] Probar en repos desechables (M1 y M3 reproducidas antes; las tres corregidas después)
  - [x] Revisión independiente, commit y CI local
    - [x] Primera pasada: 1 bloqueante (`GIT_LITERAL_PATHSPECS` apaga la búsqueda de secretos), M2 saltable y documentación que afirmaba de más
    - [x] Corregido; segunda pasada sin bloqueantes
- [x] P0.3 Archivar el change de C00 (commit de proceso). Commit `601d1d6` de P0.2 con CI local verde
- [ ] F1 Fase 1: C01, C02, C03, C04 y C05, un paquete vivo a la vez
  - [x] C01 `remove-licensing-api`: `fb7ad66`, CI local verde (detalle en `openspec/changes/remove-licensing-api/tasks.md`)
  - [x] C02 `remove-dead-playback-stacks`: revisado y commiteado; CI local sobre el commit
  - [x] C03 `platform-and-verifiable-build` (instalación reportada sin problemas; máquina limpia queda para C18)
    - [x] Prueba previa superada en Linux y Windows (`openspec/changes/archive/2026-11-30-platform-and-verifiable-build/prueba-previa.md`)
    - [x] Hallazgo: el instalador debe dar lectura a `ALL APPLICATION PACKAGES` sobre la carpeta de la app
    - [x] Decisiones confirmadas por el usuario: "1, ok" (permiso del instalador) y "2, ok version exacta" (libmpv)
    - [x] 3.a Spec (`proposal.md`, `tasks.md`, deltas) y registro de las decisiones (`dfcbdc3`)
    - [x] 3.b Política con rutas exactas (commit de proceso `4736077`)
    - [x] 3.c Tests que fallaban, build portable, Electron 45 y Node 24 (Linux: 749 tests y `npm run build` en verde)
    - [x] 3.d `fetch-libmpv`, addon con `NAPI_VERSION`, `--smoke-test`, instalador NSIS (sin compilar aún en Windows). Se agregó `src/main/entry.cjs` a la política
    - [x] 3.e CI local de Windows escrito y en verde sobre el árbol de trabajo (falta repetirlo sobre el commit)
    - [x] 3.f Revisión independiente, commit y CI local de Linux y Windows (VERDE los dos sobre `f0ddbdb`)
      - [x] Primera pasada: sin bloqueantes, 11 menores
      - [x] Corregido: comandos permitidos de más, tests de aislamiento e instalador débiles, entrada por enlaces, empaquetado sin fijar `libmpv`, `LUX_LIBMPV_DIR` heredada, carga sin `catch`, `create()` sin probar, versión de Node en CI, documentos
      - [x] Segunda pasada sin bloqueantes; corregidos sus 4 menores
      - [x] Commits en orden: controles de Windows, producto, controles de Linux. CI de Linux y Windows sobre la punta
    - [x] 3.g Instalación probada por el usuario: se instaló sin problemas y reprodujo video
    - [x] 3.h Registrar la prueba, anotar sus hallazgos en el plan y archivar C03 (commit de proceso)
  - [ ] C04 `player-video-surface`
    - [x] 4.a Política y spec (`f433a54`, `ace79a2`)
    - [x] 4.b Tests que fallan
    - [x] 4.c Superficie de video: addon, motor, IPC y hook del renderer
    - [x] 4.d Pistas, formato de pantalla y subtítulo desde archivo
    - [x] 4.e Controles: iconos con texto, listas grandes, pantalla completa, Volver y título real
    - [x] 4.f Smoke `player-controls`: pasó en Windows contra la libmpv real sobre el árbol anterior a las correcciones de la revisión (falta repetirlo sobre el commit)
    - [x] 4.g Gates, revisión independiente, commit, CI Linux y Windows
      - [x] Primera pasada de la revisión: sin bloqueantes, 9 puntos
      - [x] Corregir: salida nula del smoke, "Watch Now" tapado, aviso que no se ve, lista que queda abierta sin pistas, mouse quieto que reabre el OSD, tests débiles
      - [x] Segunda pasada sin bloqueantes; corregidos sus textos
      - [x] Commit y CI de Linux y Windows sobre el commit (VERDE los dos sobre `b290be5`)
    - [ ] 4.h Prueba del usuario en Windows. 2026-11-30: muchos canales, series y películas no se ven; otros se congelan antes de 2 segundos. Los 9 puntos no se informaron
    - [ ] 4.i Diagnóstico de la congelación (adelanta logs redactados de C05 y parte de eventos de C11)
      - [x] Causa no determinada por lectura. Hipótesis: `stream-lavf-o` con `reconnect`, motor libcurl de esta libmpv, proveedor
      - [x] Registro de reproducción redactado; `terminal=no`; sin URLs en consola
      - [x] Revisión independiente (dos pasadas; rediseño a lista cerrada)
      - [x] Commit `640fc42`, CI de Linux y Windows VERDE e instalador de diagnóstico
      - [x] Permiso del usuario para leer solo `playback.log` (2026-12-01). Causa: el corte en vivo no llega a la app (ver R5)
    - [ ] 4.j Ampliación de C04 aprobada el 2026-12-01 ("oka los 3", más cambio de canal, categorías, idioma, Info). Adelanta la reconexión de C11
      - [x] Spec: proposal, tasks y deltas (escrita por el agente; la aprobación es la del 2026-12-01)
      - [x] Tests (escritos junto con el código, no antes: queda dicho en tasks)
      - [x] Addon y motor: fin de la reproducción visible para la app; datos para Info (tests del motor escritos después del código)
      - [x] Reconexión en vivo (3 intentos), espera larga sin datos, mensajes en español, Reintentar y Volver
      - [x] Canal anterior y siguiente; panel de canales con selector de categoría (el video se achica, no se tapa)
      - [x] Recordar el idioma de audio y subtítulos
      - [x] Botón Info
      - [x] Smoke `player-controls`: el fin del archivo llega como `eof`
      - [x] Linux: typecheck, lint (0 errores, 17 advertencias previas), 955 tests; cobertura 82,52 / 84,44 / 78,87 (base `640fc42`: 81,38 / 84,04 / 77,9)
      - [x] Revisión independiente: sin bloqueantes, 6 menores. Corregidos 1 (flechas con lista abierta), 2 (respuesta tardía tras reconectar), 3 (vivo en pausa queda como reproduciendo), 4 (ancho de ventana) y 6 (tests). El 5 no aplica: `recreate_handle` espera el hilo de eventos (`stop_pump` hace `join`) antes de `clear_end`. 959 tests; cobertura 82,56 / 84,44 / 78,93
      - [x] Commit `2416b0c`, CI de Linux y Windows VERDE, instalador `C:\Users\felip\lux-ci\artifacts\2416b0cd0d5d\Lux IPTV Setup 0.1.0.exe`
      - [ ] Prueba del usuario en Windows (tasks 5.10)
      - [ ] Gates, revisión independiente, commit, CI de Linux y Windows, instalador
  - Decisiones del 2026-11-30 ("a. ok b, ok c, ok d, ok"):
    - A: adelantar los arreglos de catálogo justo después de C04 (antes de C05). Incluye:
      - Tarjetas superpuestas y lista de categorías en texto
      - Norma pedida el 2026-11-30: en toda la app, incluido Inicio, el desplazamiento de Series (flechas, sin barra horizontal)
      - Pedido el 2026-11-30: "recientes" muestra contenido antiguo. Causas: `catalog.ts:58` ordena por nombre y `persist.ts:108` guarda la hora de importación y descarta la fecha `added` del proveedor. Con M3U sin fecha no se puede saber qué es reciente
    - B: toda la interfaz en español, como cambio aparte junto con A
    - C: borrar `@electron/rebuild` y `scripts/dev-electron.sh`
    - D: descargar el navegador de Playwright, ejecutar E2E y permitir el comando

---

# Pedidos y reportes del usuario (lista viva)

Anotar aquí cada mejora o problema que informe, con su número. Se marca solo cuando el usuario confirma en Windows que quedó bien.

- [ ] R1 Cambiar el audio no funciona (canales, series, películas). Corregido en C04; falta su prueba
- [ ] R2 Cambiar el tamaño de pantalla no funciona. Corregido en C04; falta su prueba
- [ ] R3 Elegir subtítulos no funciona. Corregido en C04; falta su prueba
- [ ] R4 Los iconos del reproductor no se entienden. Rehechos con texto en C04; falta su opinión
- [ ] R5 Muchos canales, series y películas no se ven; otros se congelan antes de 2 segundos. Abierto, causa sin determinar; entregado el instalador de diagnóstico `640fc42`
- [ ] R6 Falta una lista de categorías en texto para navegar. Catálogo (decisión A)
- [ ] R7 Las tarjetas de canales en vivo se superponen. Catálogo (A)
- [ ] R8 Un solo desplazamiento en toda la app, incluido Inicio: el de Series, sin barra horizontal. Catálogo (A)
- [ ] R9 "Recientes" muestra contenido antiguo. Catálogo (A); causas identificadas
- [ ] R10 Toda la interfaz en español (decisión B)
- R5, dato nuevo (2026-12-01): aparece "libmpv failed to open / The origin stream did not start". Hay `playback.log` en el PC (existe; no leído, falta el permiso). Candidato en el código, sin confirmar: el addon marca fallida la apertura ante cualquier `end-file` y no mira el motivo (redirect o stop incluidos). El texto del error además es técnico y no ofrece reintentar
- R5, log leído con permiso (2026-12-01, 10 reproducciones de 03:15 a 03:41 UTC; el usuario dice que ya no se le congelan): 8 sin congelarse (1 película, 1 episodio, 6 en vivo), 0 cuadros perdidos, decodificación por hardware (d3d11va). Las 2 que fallaron (en vivo 7509 y 7515) recibieron HTTP 404 del proveedor: el canal no existe en el servidor, no es un error de la app. Las 4 pausas para cargar (de 1 a 4 s) vinieron justo después de un salto o de cambiar el audio o el subtítulo, y son normales. Queda descartado el candidato del addon para estos casos. Lo que sí se debe cambiar: el error "libmpv failed to open" tiene que decir "Este canal no está disponible en el proveedor" y ofrecer reintentar (va a C05 o al catálogo)
- R5, causa encontrada (2026-12-01, Warner Channel, en vivo 2700, de 03:46 a 03:59 UTC): abrió y se reprodujo 40 s. A las 03:46:49 el proveedor respondió 404 al recargar la lista HLS (dos veces). mpv consumió los ~15 s que tenía cargados y terminó la reproducción a las 03:47:06 (`end-file reason=0`). Durante los 12 minutos siguientes la app mostró negro con el botón Pausa, porque el addon solo escribe el `end-file` en el log y no avisa al motor ni a la pantalla (`addon.cc:327`). Es un error de la app: falta reconectar en vivo y avisar si no se puede. Propuesta de change pendiente de aprobación
- [ ] R11 "Algunos canales no se ven en 16:9; solo con Zoom, que corta". En la captura la imagen mide 1562×880 (1,775, o sea 16:9); las franjas laterales aparecen porque las bandas del OSD quitan alto. Según el log, el área de video mide 2560×1113 o 1184 con los controles visibles, 2560×1369 con la ventana maximizada y 2560×1440 (16:9 exacto) en pantalla completa. O sea, la imagen sí crece al ocultarse los controles, y las franjas desaparecen solo en pantalla completa. Pendiente decisión: bandas más bajas, o controles flotando sobre el video (cambia D-14). Ojo: el video es una ventana nativa y la interfaz no se puede dibujar encima; flotar exige una ventana transparente aparte (cambio grande)
- [ ] R12 Favoritos. Catálogo
- [ ] R13 Ocultar canales y categorías. Catálogo
- [ ] R14 Ficha de serie con temporadas, puntaje y tráiler (C13/C14)
- [ ] R15 Etiquetas de calidad (4K, FHD) por el nombre. Catálogo
- [ ] R16 Ajustar el desfase del subtítulo
- [ ] R17 Vistos recientemente. Catálogo
- [ ] R18 Buscador en canales, películas y series. Catálogo
- [ ] R19 Cambiar de canal y navegar categorías desde el reproductor. C04 (4.j)
- [ ] R20 Recordar idioma de audio y subtítulos. C04 (4.j)
- [ ] R21 Botón Info con datos de la conexión. C04 (4.j)
- [ ] R22 Datos de TMDB (2026-12-01): el usuario guardó su clave, pero la ficha de "Sr." (VOD DOCUMENTALES) sigue con "No enriched metadata available". Causa en el código: solo las grillas de Películas, Series y "ver todo" ponen títulos en la cola (`useEnrichedPosters.ts:42`); la ficha, Inicio y la búsqueda solo leen. Además, el preprocesador no quita comillas (`"Sr."`); puede que la búsqueda falle, sin confirmar. Prueba pedida: abrir la categoría en una grilla, esperar un minuto y volver a la ficha. Corrección: la ficha pide sus datos al abrirse. Va al paquete de catálogo, con spec antes
- Fuera del plan por decisión del 2026-12-01: grabación

## Prueba del 2026-12-08 y formato en vivo (plan aprobado)

- Prueba de `2416b0c`: la reconexión y el cambio de canal funcionan; tres canales se cortaron y volvieron (404 del proveedor al recargar la lista HLS). No cierra C04
- [x] 6.1 Tests que fallan
- [x] 6.2 Main: TS con respaldo HLS, límite de apertura, formato en Info
- [x] 6.3 Interfaz: ajuste, memoria por canal, primer reintento inmediato
- [x] 6.4 Smoke `live-format`
- [x] 6.5 Commit `2b0ed25`, CI Linux y Windows VERDE, instalador `C:\Users\felip\lux-ci\artifacts\2b0ed25d9844\Lux IPTV Setup 0.1.0.exe`
- [ ] 6.6 Prueba del usuario: 15 a 30 min en los canales que se cortaron; después leer `playback.log`. Primera pasada (2026-12-09): MPEG-TS abre en 10 de 10 canales; duró muy poco para juzgar los cortes
- Informe de la persona (2026-12-09): un episodio no cargó y no se reintentó solo. Aprobado el 2026-12-09 (C04, tasks 7): reintento automático en películas y series (también al fallar la apertura), no pisar la posición guardada tras un corte, y no tratar un `eof` a mitad de video como final. Hecho en `892d103`; falta la prueba de la persona (7.4)
- Duda sobre TMDB (2026-12-09): funciona a medias (umbral de coincidencia por nota, sin español, sin reparto, géneros ni duración; la ficha no busca). Propuesto como siguiente paquete tras cerrar C04
- Pendientes sin decidir: orden del catálogo, favoritos y buscador, franjas del video (R11)
- [x] 6.6 Prueba larga (2026-12-11): 7 canales en MPEG-TS, unas 2 h 31 min, sin cortes ni reconexiones; 3 paradas de ~1 s. Registrado en `c1bff16`

## Paquete de navegación (2026-12-11, `openspec/changes/catalog-navigation/`)

- Pedido: menú lateral que no se pierda al bajar; Inicio con lo último agregado (el banner "Sr." sale del orden por nombre); filas de Inicio con flechas como las de las secciones; buscar, ordenar y filtrar en Series, Películas y En vivo
- Decisiones de la persona: paquete nuevo con C04 en pausa; banner que mezcla películas y series; buscador, lista de categorías, orden y filtro por año y calidad; español, Favoritos, calidades agrupadas e icono de Series con menú en la ficha
- [x] Recorrido de pantallas en Windows
- [x] Política solo con la spec; borrador de proposal, deltas y tasks
- [x] TMDB sumado al paquete a pedido de la persona; spec ampliada (C13 en main, `library.db`)
- [x] Aprobación de la spec por la persona (2026-12-11, "Sí, apruebo"); política con rutas de producto
- [x] Implementación según `tasks.md` del change: contratos compartidos (yo), main (agente 1) e interfaz (agente 2) en paralelo; integración y gates (yo)
- [x] Revisión independiente y correcciones; gates en verde (1157 tests)
- [x] Commit, CI Linux y Windows, instalador (`eabbbd3`, VERDE en ambos)
- [ ] Prueba de la persona (tasks 9.4): primera vuelta estable; pidió mejorar fichas
- [x] Borrador de la ampliación "Fichas" (sección 10 de tasks) con opciones elegidas el 2026-12-12
- [x] Aprobación de la ampliación (2026-12-12)
- [x] Implementar sección 10, gates (1271 tests) y revisión independiente con correcciones
  - Interfaz (agente): [x] fondo fijo, paneles, fila de capítulos, Continuar, parecidas, pantalla de persona; [x] correcciones de revisión (fondo `-top-6`, títulos limpios, temporada 0, desenfoque liviano)
- [x] Commit, CI Linux y Windows, instalador de la ampliación (`57f123a`, VERDE en ambos)
- [ ] Prueba de la persona de las fichas (tasks 10.9)
  - Main (agente): [x] id del reparto y caché vieja con 0; [x] fondo `original` en la ficha; [x] `catalog:related`; [x] `tmdb:personTitles` con `tmdb_person_cache`; [x] tests; [x] typecheck y lint verdes; test: 4 fallos de interfaz (trabajo en curso del otro agente)
  - Correcciones de revisión en main (agente): [x] reparto viejo sin id se vuelve a pedir; [x] `catalog:related` sin repetidos (serie por título, película por nombre de caché); [x] related y personTitles filtran en SQL; [x] persona sin `combined_credits` no se guarda; [x] tests y gates (typecheck, lint 0 errores, 1271 tests)
- [x] Fichas v2 (2026-12-12), main (agente): [x] `tmdb:details` v2 y caché vieja sin v2; [x] `tmdb:season` con `tmdb_season_cache`; [x] quitar `app:openTrailer`; [x] Referer para el embed de YouTube y bloqueo de navegación y ventanas; [x] tests; [x] typecheck main/preload y lint (0 errores) verdes; test: 11 fallos de interfaz (trabajo en curso del otro agente)
- [x] Fichas v2 (2026-12-12), interfaz (agente): [x] marcas de visto en `lux-playback` y Continuar con marcas; [x] cabecera a pantalla completa con datos v2; [x] panel Información y "Reparto y equipo"; [x] "Títulos similares" chicas y orden; [x] fila de temporadas y página de temporada; [x] tráiler dentro de la app y CSP; [x] mocks y tests; [x] typecheck, lint (0 errores, 18 advertencias) y test (1329 tests, 122 archivos) verdes; cobertura de líneas 92,74 %
  - Correcciones de revisión de interfaz (agente): [x] 1 el reproductor no borra la marca de vista; [x] 2 marcar un capítulo suelto no mueve Continuar; [x] 3 marca por capítulo en series de una temporada; [x] 4 tráiler: cierre al cambiar de ruta y aviso de error; [x] 5 atribución de TMDB en ficha y temporada; [x] 6 clave TMDB invalida todo `['tmdb', ...]`; [x] 7 temporadas sin contar la 0; [x] gates (typecheck, lint 0 errores y 18 advertencias, 1362 tests en 126 archivos; cobertura de líneas 93,16 %)
- Cubre R6, R8, R9, R10, R12, R14, R15, R18 y R22. Fuera: Guía (C15), cifrado de la clave (C07), R13, R17

## Para retomar (2026-12-01, antes de reiniciar el PC)

- C04 ampliado: commits `2416b0c` (producto) y `7478642` (evidencia), con push a `feat/lux-iptv-player-mpv`. CI Linux y Windows VERDE
- Instalador en `C:\Users\felip\lux-ci\artifacts\2416b0cd0d5d\Lux IPTV Setup 0.1.0.exe`, SHA-256 `8BD99FC5…EFD987`
- Pendiente del usuario: la prueba 5.10 (cortar la red, cambiar de canal y categoría, idioma, Info), probar R1–R4, decidir R11 y probar R22
- Siguiente paso: con los resultados, cerrar o archivar C04; después escribir la spec del paquete de catálogo (R6–R9, R12, R13, R15, R17, R18, R22) y la de la interfaz en español (R10)

---

# Propuestas G0 y C00 (solo documentos)

No autorizaba cambios de producto ni de controles en ese momento.

- [x] 1. Revisar el diff de `main`, sus tests y el formato de las specs
- [x] 2. Redactar G0 en `docs/planning/G0-DESBLOQUEO-ARNES.md`
- [x] 3. Redactar el change `openspec/changes/ingest-lifecycle-closeout/`
- [x] 4. Gates: typecheck y lint en verde; test intermitente (`useClearTmdbKey`), anotado en la spec de C00
