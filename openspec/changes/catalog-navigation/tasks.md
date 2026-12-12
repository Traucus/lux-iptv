# Tasks: C14a Catalog Navigation

## 0. Apertura

- [x] 0.1 Recorrido de pantallas en Windows (2026-12-11) y alcance elegido por la persona
- [x] 0.2 C04 en pausa; política del paquete solo con la spec
- [x] 0.3 TMDB sumado al paquete por pedido de la persona (2026-12-11)
- [x] 0.4 Aprobación de la spec por la persona (2026-12-11, "Sí, apruebo")
- [x] 0.5 Política con las rutas de producto

## 1. Datos del catálogo (main)

Implementado el 2026-12-11 en dos mitades paralelas (main e interfaz) sobre contratos compartidos escritos antes. Los tests se escribieron junto con el código, no siempre antes.

- [x] 1.1 Tests: migración `0005`, fechas de Xtream, año y calidad, orden por fecha, guardado tras migrar
- [x] 1.2 Migración `0005` con su down; cálculo al arrancar de las filas previas
- [x] 1.3 Ingesta: fecha del proveedor, año y calidad (también llena `year` con el año de Xtream)
- [x] 1.4 `catalog:list` con orden, año, calidad y género; `catalog:facets`

## 2. Biblioteca y favoritos (main)

- [x] 2.1 Tests: `library.db`, guardado, favoritos que sobreviven al refresh
- [x] 2.2 `library.db` y `favorites:*` con Zod, preload y `api.ts`

## 3. TMDB en main

- [x] 3.1 Tests: corpus de 33 nombres, coincidencia, 429, sin red, 401, idioma, caché
- [x] 3.2 Preprocesador, cliente, coincidencia (umbral 0,8 justificado por el corpus), cola y caché en main
- [x] 3.3 Enriquecimiento en las lecturas del catálogo; pasada de fondo 10 s después de arrancar y tras cada ingesta
- [x] 3.4 `tmdb:details` y `app:openTrailer`; quitado `tmdb:getKey`
- [x] 3.5 Borrado el enriquecimiento del renderer y sus tests; también `services/queue.ts`, que solo usaba el worker

## 4. Marco y filas

- [x] 4.1 Tests: menú fijo (estructura en siete rutas), ficha con menú, filas sin barra
- [x] 4.2 `AppShell` como ruta de diseño; las páginas dejan de armar su `Sidebar`
- [x] 4.3 Menú en español, icono de Series y entrada Favoritos
- [x] 4.4 Un solo componente de fila con flechas (`CategoryRow`); se borra `ContentCarousel` y se corrige la tarjeta de canal superpuesta

## 5. Inicio

- [x] 5.1 Tests: banner rotativo con temporizadores falsos, pausa, mezcla de tipos
- [x] 5.2 Banner y filas

## 6. Secciones

- [x] 6.1 Tests: búsqueda en main, categoría, filtros, "Ver todo", cargar más, limpiar
- [x] 6.2 Barra de herramientas, lista de categorías y grilla paginada; el estado vive en la URL. Un orden distinto de A–Z también pasa a la grilla
- [x] 6.3 Agrupación de calidades de canales

## 7. Favoritos y fichas

- [x] 7.1 Tests: alternar, pantalla, ficha con reparto y tráiler
- [x] 7.2 Botones de favoritos y pantalla Favoritos
- [x] 7.3 Fichas dentro del marco, con datos de TMDB y sin textos repetidos

## 8. Idioma

- [x] 8.1 Textos fuera del reproductor en español (tuteo); Ajustes con cambiar y borrar la clave y la atribución. Pendiente: los textos de los E2E de Playwright, que no forman parte del gate

## 9. Cierre

- [x] 9.1 typecheck sin errores; lint 0 errores (18 advertencias, `no-console`); 108 archivos y 1157 tests; cobertura 91,36 / 87,17 / 87,52 / 91,36 (base `2e8af14`: 83,21 / 85,35 / 79,48)
- [x] 9.2 Revisión independiente, una pasada: sin bloqueantes ni altos; 5 medios ("Ungrouped" en inglés y su "Ver todo" vacío; títulos pendientes para siempre con clave ilegible y sondeo sin fin; `pendingTmdb` que nunca llega a 0; series repetidas por episodio en grillas, banner y recientes; `library.db` dañada que impedía arrancar) y 9 bajos (Retry-After tras la espera de fondo; detalle fuera de la cola; reintento sin año que filtraba por año; escritura cada 2 s; filtro por género; búsqueda con tildes; banner sin imagen; scroll entre pantallas; total de "Ver todo" en canales). Corregidos todos (el del filtro por género no hacía falta); búsqueda sin tildes con la columna `search_name` en `0005`. Sin segunda pasada
- [x] 9.3 Commit, `ci-local.sh`, `ci-windows.sh`, instalador
  - Commit `8cca76b`: `ci-local.sh` VERDE. `ci-windows.sh` ROJO por el entorno, no por el código: node-gyp no encuentra Visual Studio ("Could not find any Visual Studio installation to use"). En el PC, `C:\Program Files (x86)\Microsoft Visual Studio\18` está vacía y falta el instalador de Visual Studio; el 2026-12-09 compiló bien con `2e8af14`
  - 2026-12-12: la persona reinstaló Build Tools. `ci-windows.sh eabbbd3` VERDE (smokes `playback-log`, `live-format` y `renderer` ok). Instalador `C:\Users\felip\lux-ci\artifacts\eabbbd325144\Lux IPTV Setup 0.1.0.exe`, SHA-256 `88D6EFB777DA4DC88E3AFB473291C45BD2C31E5FCBA2B61D1115459129F2AEDB`
- [ ] 9.4 Prueba de la persona: actualizar la lista; menú fijo al bajar en todas las pantallas y en la ficha; banner que rota entre lo último agregado; filas de Inicio con flechas; buscar, ordenar y filtrar (año, calidad, género) en las secciones; lista de categorías; canal con varias calidades en una tarjeta; favoritos tras reiniciar y actualizar; fichas con fondo, sinopsis en español, reparto y tráiler; todo en español
  - 2026-12-12, primera vuelta: la persona dice que todo lo que vio estuvo "súper estable"; fichas con fondo, sinopsis en español, reparto y tráiler vistas en "Enemigo público" y "Avatar: La leyenda de Aang". Pidió mejorar las fichas: ampliación de la sección 10
- [ ] 9.5 Retomar la prueba de C04 (tasks 7.4 de `player-video-surface`)

## 10. Ampliación: fichas

- [x] 10.0 Aprobación de la ampliación por la persona (2026-12-12, tras la maqueta: "me gusta probemoslas")
- [x] 10.1 Tests y limpieza de títulos de capítulo en `shared`, con nombres reales del proveedor
- [x] 10.2 Tests y `catalog:related` en main, con y sin géneros
- [x] 10.3 Tests y `tmdb:personTitles` con `tmdb_person_cache` en `library.db`; `id` en el reparto
- [x] 10.4 Fondo a pantalla completa fijo, velo solo detrás del texto y paneles translúcidos; fondo `original`
- [x] 10.5 Fila de capítulos con flechas, título limpio, progreso y apertura donde quedaste; botón Continuar o Siguiente
- [x] 10.6 Filas "Más como esta" y "Series parecidas"; orden de secciones
- [x] 10.7 Pantalla de persona `/persona/:id`
- [x] 10.8 Gates, revisión independiente, commit, `ci-local.sh`, `ci-windows.sh`, instalador
  - Commit `57f123a`: `ci-local.sh` y `ci-windows.sh` VERDE. Instalador `C:\Users\felip\lux-ci\artifacts\57f123ac4091\Lux IPTV Setup 0.1.0.exe`, SHA-256 `3BE806E9F1A3FFABADF1B9527E818825FF86D1CA834446B371FDCC2B14295871`
  - Gates: typecheck sin errores; lint 0 errores (18 advertencias `no-console` previas); 115 archivos y 1271 tests; cobertura 92 / 88,09 / 88,02 / 92 (antes 91,36 / 87,17 / 87,52 / 91,36)
  - Revisión independiente, una pasada: 1 alto (reparto guardado sin id, sin enlace hasta 30 días), 6 medios (fondo 24 px corrido por el padding de `main`; títulos limpios con restos "(2014)", "ES", "(Latino)", "(US)"; temporada 0 como primera; parecidas repetidas por categoría; recorrido completo de la tabla en main; película "Reproducir" con 90 % o más frente a la spec) y 4 bajos (título igual a la serie queda "Capítulo N"; duración desconocida; endpoint de persona distinto a la spec; desenfoque costoso). Corregidos todos salvo el título igual a la serie (aceptado) y el desenfoque (más liviano, a mirar en Windows). Spec ajustada: película "Continuar" bajo 90 %, temporada 0 solo si es la única, `/person/{id}` con `append_to_response`. Sin segunda pasada
- [x] 10.9 Prueba de la persona (2026-12-12, primera vuelta): fondo visible y capítulos en fila con títulos limpios en "Avatar"; pidió cabecera a pantalla completa, más información, tráiler dentro de la app, similares al final y estructura de temporadas: ampliación v2, sección 11. Prueba original: fondo visible en "Enemigo público" y "Avatar"; parecidas; capítulos en fila con títulos limpios; Continuar tras ver medio capítulo; actor que lleva a sus títulos

## 11. Ampliación: fichas v2

- [x] 11.0 Maquetas aprobadas por la persona (2026-12-12), con "Marcar como vista"
- [x] 11.1 Main: `tmdb:details` ampliado (frase, votos, clasificación CL/EE. UU., equipo, cadena, estado, temporadas, países, título e idioma original) con caché vieja que se vuelve a pedir; póster `w500`
- [x] 11.2 Main: `tmdb:season` con `tmdb_season_cache`; quitar `app:openTrailer`; política de contenido con `frame-src` solo para `youtube-nocookie.com`
- [x] 11.3 Interfaz: cabecera a pantalla completa, panel de información con reparto y equipo, orden nuevo, "Títulos similares" más chicos
- [x] 11.4 Interfaz: fila de temporadas y página `/content/series/:id/temporada/:n` con grilla de capítulos y datos de TMDB
- [x] 11.5 Interfaz: marcar como visto en película, capítulo, temporada y serie; contadores y Continuar con marcas
- [x] 11.6 Interfaz: ventana del tráiler dentro de la app
- 11.7 avance: gates typecheck sin errores, lint 0 errores (18 `no-console` previas), 126 archivos y 1362 tests, cobertura 93,16 / 88,9 / 88,94 / 93,16. Revisión independiente, una pasada: sin bloqueantes; 3 medios (marca de visto borrada al abrir y salir del reproductor; marcar un capítulo viejo movía Continuar; serie de una temporada sin ✓ por capítulo) y 9 bajos (Esc dentro del video; sin aviso de error del tráiler; atribución TMDB; temporada guardada oculta sin clave; consultas de temporada sin refrescar al guardar la clave; búsqueda sin año; tiempo agotado como error; tráiler abierto al navegar; especiales en el conteo). Corregidos todos; Esc dentro del video no se puede capturar (spec aclarada). Sin segunda pasada
- [ ] 11.7 Gates, revisión independiente, commit, `ci-local.sh`, `ci-windows.sh`, instalador; prueba del tráiler incrustado en Windows
  - Commit `4363e9a`: `ci-local.sh` y `ci-windows.sh` VERDE. Instalador `C:\Users\felip\lux-ci\artifacts\4363e9ad1e2f\Lux IPTV Setup 0.1.0.exe`, SHA-256 `CA9367863EC7AF4DE9E84A7D5FD7E1A4BC58F358ABC78CB7E6ABB2F682773CF5`. Falta la prueba del tráiler incrustado en Windows
- [ ] 11.8 Prueba de la persona: cabecera llena la pantalla; información y reparto; temporadas de una serie larga y página de temporada; marcar como visto; tráiler dentro de la app
