# Proposal: C14a Catalog Navigation

**Estado:** APROBADA por la persona el 2026-12-11 ("Sí, apruebo"). Alcance elegido por la persona el 2026-12-11; ese mismo día pidió sumar TMDB "para terminar con lo que es la interfaz de una vez". Adelanta parte de C14, C13 salvo el cifrado de la clave, y la decisión B del 2026-11-30 (interfaz en español). C04 queda en pausa hasta la prueba de la persona.

**Ampliación "Fichas" (2026-12-12):** APROBADA por la persona el 2026-12-12 tras ver la maqueta ("me gusta probemoslas"), antes que los arreglos de audio y subtítulos de C04. Ver la sección al final.

## Intent

Que la app sea fácil de recorrer: el menú siempre a mano, un Inicio con lo nuevo de verdad y herramientas para encontrar una película, una serie o un canal sin bajar fila por fila.

## Evidencia

Recorrido de todas las pantallas en Windows el 2026-12-11, con la lista del proveedor cargada:

| Síntoma | Causa en el código | Certeza |
|---|---|---|
| El menú lateral desaparece al hacer scroll | Cada página arma su propio `Sidebar` dentro de un `div` `min-h-screen`; el `main` crece y se desplaza la ventana entera, no el `main` | Confirmada |
| La ficha de película o serie no tiene menú, solo "Back" | `DetailPage` no usa el `Sidebar` | Confirmada |
| El banner de Inicio muestra siempre "Sr." | `featured = recentMovies[0]`, y "recientes" es `catalog:list` con `ORDER BY name`: `"Sr."` queda primera porque la comilla va antes de la A | Confirmada |
| "Recientes" muestra contenido antiguo (R9) | `ORDER BY name` en `catalog.ts`; `persist.ts` guarda la hora de importación y descarta `added` de Xtream | Confirmada |
| Las filas de Inicio tienen barra de desplazamiento; las de Películas, Series y En vivo tienen flechas (R8) | Inicio usa `ContentCarousel`; las demás, `CategoryRow` | Confirmada |
| Series, Películas y En vivo muestran todas las categorías de una vez, sin buscar, ordenar ni filtrar (R6, R18) | Las páginas solo dibujan filas por categoría; `catalog:list` ya acepta `search` y `groupTitle`, pero ninguna pantalla los usa | Confirmada |
| Favoritos no hace nada (R12) | `onAddToFavorites={() => undefined}` en `DetailPage`; no hay tabla ni pantalla | Confirmada |
| Un canal aparece 4 veces (FHD, HD, HQ, LQ) (R15) | Cada calidad es una entrada del proveedor con su nombre | Confirmada |
| El icono de Series es una estrella, que parece Favoritos | `ICON_SERIES` en `Sidebar.tsx` | Confirmada |
| Textos mezclados en inglés y español (R10) | "Movies", "Continue Watching", "Recent Movies", "No enriched metadata available" (dos veces en la ficha), "Ver todo", "Back" | Confirmada |
| Fichas sin datos de TMDB aunque hay clave (R22) | El enriquecimiento corre en un worker del renderer; acepta un resultado solo si la nota dividida por 10 pasa 0,85; busca sin idioma; solo encolan las grillas; la ficha y el Inicio solo leen | Confirmada |
| Año mal leído ("2012 - 2009") | `YEAR_REGEX` toma el primer número de 4 cifras, aunque sea el título | Confirmada |
| La clave TMDB llega al renderer | `tmdb:getKey` devuelve la clave en claro | Confirmada |

## Scope

### In Scope

Marco de la app:

- Un único marco con el menú lateral fijo para Inicio, En vivo, Películas, Series, Favoritos, Guía, Ajustes, las fichas y "Ver todo". Solo se desplaza el contenido. El reproductor sigue a pantalla completa, sin menú.
- Menú en español: Inicio, En vivo, Películas, Series, Favoritos, Guía, Ajustes. Icono nuevo para Series (pantalla con capas) y un corazón para Favoritos.

Inicio:

- Banner que rota cada 8 s entre las 5 películas y series agregadas más recientemente por el proveedor que tengan imagen, con puntos para elegir y pausa con el mouse encima.
- Filas: Continuar viendo, Películas agregadas recientemente, Series agregadas recientemente, Favoritos (si hay) y Canales.
- Todas las filas de la app con el mismo desplazamiento: flechas al pasar por el borde y sin barra.

Datos del catálogo (migración `0005` en `catalog.db`):

- Columnas nuevas en películas, series y canales: `provider_added_at` (fecha de alta del proveedor), `title_year` (año del proveedor o del nombre), `quality` (etiqueta de calidad del nombre) y `derived` (marca de cálculo hecho).
- `provider_added_at` se llena con `added` de Xtream (películas y canales) y con `last_modified` de series cuando viene. En M3U queda vacía. Hay que actualizar la lista una vez para tener las fechas.
- `title_year` y `quality` los calcula la ingesta; las filas que ya existen se completan al arrancar.
- "Agregadas recientemente" ordena por `provider_added_at` descendente y, sin fecha, por orden de importación (`id` descendente).
- Main guarda la base en disco justo después de migrar, para que la ingesta (otro hilo, que lee el archivo) vea las columnas nuevas.

Datos propios de la persona (`library.db`, nueva):

- Favoritos y caché de TMDB van en una base aparte, solo de main. La ingesta reescribe `catalog.db` y main la recarga; lo que main escribiera ahí se perdería (problema de dos dueños, C06). Main guarda `library.db` en disco al poco de cada cambio y al salir.

En vivo, Películas y Series:

- Barra superior con buscador, orden (Agregadas recientemente, A–Z, Año) y filtros por año y por calidad (4K, FHD, HD, SD; En vivo también HQ y LQ).
- Lista de categorías en texto a la izquierda del contenido; al elegir una, se ve su grilla completa.
- Sin búsqueda, filtro ni categoría elegida se ven las filas por categoría, como hoy. Con cualquiera de ellos, una grilla que carga más al llegar al final.
- La búsqueda abarca toda la sección, no solo lo cargado.
- Año: el campo del proveedor o, si falta, un año entre paréntesis en el nombre. Calidad: etiqueta en el nombre (`4K`, `UHD`, `FHD`, `1080`, `HD`, `720`, `HQ`, `LQ`, `SD`).

Canales con varias calidades:

- En una categoría, las entradas que solo difieren por la etiqueta de calidad o por un sufijo `op2`/`op3` se muestran como una tarjeta. La tarjeta muestra las calidades como botones; un clic en la tarjeta abre la mejor (4K > FHD > HD > HQ > SD > LQ).
- El reproductor no cambia: anterior y siguiente siguen la lista del proveedor.

TMDB en main (C13):

- Cliente, preprocesador y cola en main. El renderer ya no habla con TMDB ni guarda enriquecimiento: se borran el worker, el controlador, el cliente, el preprocesador y las tablas de IndexedDB de enriquecimiento. `idb` y `fake-indexeddb` quedan porque los usa la posición de reproducción (C12).
- Idioma: español de México; si falta la sinopsis, la de España y luego la inglesa.
- Coincidencia por título y año, nunca por la nota: se compara el título limpio con `title` y `original_title` de los 5 primeros resultados; se acepta con parecido alto y año igual o a un año de distancia. Sin año, solo título. Si no hay coincidencia, "sin datos" por 7 días; un error de red o un 5xx no pisa lo guardado y se reintenta después.
- Cola en main sin duplicados, 4 pedidos a la vez, respeta `Retry-After` en 429. Primero lo que está en pantalla (Inicio, filas, grillas, ficha); después, de a poco, el resto del catálogo de películas y series, para que el filtro por género abarque todo.
- `catalog:list` y `catalog:grouped` devuelven cada título ya con póster, fondo, sinopsis, nota y géneros de TMDB. La interfaz vuelve a pedir mientras queden títulos pendientes.
- Ficha: `tmdb:details` trae al abrir fondo grande, sinopsis, géneros, duración, nota, año, reparto con fotos (10) y tráiler. El tráiler abre YouTube en el navegador desde main, que solo acepta un identificador de video de YouTube.
- Filtro por género en Películas y Series, con nombres en español.
- Año corregido: solo un año entre paréntesis o al final del nombre, entre 1900 y el año próximo, y nunca si el título quedaría vacío. Se quitan comillas al buscar.
- Se elimina `tmdb:getKey`: la clave no sale de main. En Ajustes se puede cambiar o borrar.
- Atribución de TMDB en Ajustes y en la ficha.

Favoritos:

- Tabla `favorites` en `library.db` e IPC `favorites:list`, `favorites:toggle` y `favorites:has`, validados con Zod.
- Se guardan por tipo y nombre, no por `id`, porque hoy los `id` cambian al actualizar la lista (C07). C07 los pasa a la identidad estable.
- Botón en la ficha de película y serie y en la tarjeta de canal. Pantalla Favoritos con tres filas: canales, películas y series.

Fichas:

- Dentro del marco con menú. Textos en español. Sin el grupo ni el aviso de TMDB repetidos; el aviso, si no hay datos, una vez y en español.

Idioma:

- Toda la interfaz fuera del reproductor en español: menú, Inicio, secciones, fichas, "Ver todo", Guía, Ajustes, estados vacíos y errores. El reproductor ya lo está.

### Out of Scope

- Guía de TV: no se consulta la EPG ni se arregla "No programme" (C15). Solo cambia el idioma.
- Cifrado de la clave TMDB con `safeStorage` y quitar `node-machine-id` y `encryption.ts`: pasa a C07, junto con las credenciales, para no obligar ahora a escribir la clave de nuevo. Así este paquete no toca `package.json`.
- Identidad estable y credenciales (C07); refresh en dos fases (C08); cambio de base a `better-sqlite3` (C06). La migración `0005` y `library.db` se escriben para sql.js y se portan en C06.
- Navegación por teclado y control remoto (C17).
- Ocultar canales o categorías (R13) y vistos recientemente (R17).

## Riesgos

- Rendimiento: hay categorías con cientos de títulos y la grilla de "Ver todo" no está virtualizada. Se pagina de a 60 desde main; la virtualización completa queda en C14.
- Agrupar calidades depende de cómo nombra el proveedor; un nombre raro queda como tarjeta suelta, sin perder el canal.
- Favoritos por nombre: dos títulos con el mismo nombre y tipo comparten favorito hasta C07.
- TMDB completo de todo el catálogo lleva tiempo (miles de títulos); mientras tanto el filtro por género muestra solo lo ya enriquecido y lo dice.
- Una coincidencia equivocada de TMDB muestra datos de otra obra; el umbral de parecido se fija con un corpus de nombres reales del proveedor en los tests.

## Verificación

- `npm run typecheck`, `npm run lint`, `npm test`, cobertura sin bajar; `ci-local.sh` y `ci-windows.sh` en verde.
- Tests de componentes para el marco fijo, el banner, la barra de herramientas y la agrupación; tests de main para el orden por fecha, la migración y los favoritos.
- Revisión por un agente que no implementó.
- Prueba de la persona en Windows, con la lista actualizada (ver `tasks.md`).

## Ampliación: fichas (2026-12-12)

**Estado:** APROBADA el 2026-12-12. Pedida por la persona al probar el instalador de `eabbbd3`; opciones elegidas el 2026-12-12: parecidas por género, capítulos en fila con flechas, títulos de capítulo limpios, botón Continuar en series y reparto clicable. Descartadas: recomendaciones de TMDB y sinopsis por capítulo.

### Evidencia

Capturas de la persona en Windows (pantalla de 2560 px de ancho) de "Enemigo público" y "Avatar: La leyenda de Aang":

| Síntoma | Causa en el código | Certeza |
|---|---|---|
| El fondo casi no se ve | `DetailHeader` encierra la imagen en una caja de 440 px y le pone dos velos: de abajo (`via-black/60`) y de la izquierda (`from-black/80`) | Confirmada |
| El fondo se ve borroso en pantallas grandes | Se pide a TMDB en `w1280` | Probable |
| Bajo la ficha de película queda media pantalla vacía | Solo hay reparto y atribución | Confirmada |
| En series hay que bajar hasta el final para ver el reparto | `EpisodeGrid` muestra todos los capítulos de la temporada en dos columnas, antes del reparto | Confirmada |
| Títulos de capítulo repetidos: "Ep. 1 — Avatar: La leyenda de Aang - S01E01 - El muchacho en el iceberg" | Se muestra el nombre del proveedor completo, que ya trae la serie y `S01E01` | Confirmada |
| "Reproducir" en una serie no dice qué capítulo abre ni sigue donde quedaste | El botón no lee las posiciones guardadas (`lux-playback`) | Confirmada |

### Scope

Fondo:

- La imagen de fondo ocupa todo el ancho y alto visible del área de contenido, queda fija al bajar y se funde a oscuro hacia abajo. El velo oscuro va solo detrás del texto de la cabecera; el resto de la imagen se ve.
- La ficha pide el fondo a TMDB en `original`. Las filas y el banner siguen en `w1280`.
- Las secciones bajo la cabecera (capítulos, parecidas, reparto) van en cajas translúcidas con desenfoque, para que el fondo se vea detrás.

Orden de la ficha:

- Película: cabecera, "Más como esta", reparto, atribución.
- Serie: cabecera, capítulos, "Series parecidas", reparto, atribución.

Capítulos:

- Pestañas de temporada como hoy, y debajo una fila horizontal con flechas (la misma de Inicio) con tarjetas 16:9: imagen, número y título limpio.
- Título limpio: se quita el nombre de la serie, `SxxEyy` o `NxNN` y los separadores sobrantes. Si no queda nada, "Capítulo N".
- Al abrir la ficha, la fila muestra la temporada y el capítulo donde quedaste.

Continuar:

- Con las posiciones que ya guarda el reproductor (`lux-playback`), el botón principal de la serie dice:
  - "Continuar T1 E3" si el último capítulo visto quedó a menos del 90 %;
  - "Siguiente: T1 E4" si quedó al 90 % o más y existe el siguiente (puede ser de la temporada siguiente);
  - "Reproducir T1 E1" si no hay nada visto.
- Las tarjetas de capítulo muestran una barra de progreso, y una marca de visto desde el 90 %.
- En películas, si hay posición guardada por debajo del 90 %, el botón dice "Continuar"; el reproductor ya retoma.
- La temporada 0 (especiales) no cuenta como primera, salvo que sea la única.

Más como esta / Series parecidas:

- IPC nuevo `catalog:related({type, id, limit})`, validado con Zod: hasta 20 títulos del mismo tipo que comparten al menos un género de TMDB con el abierto, sin repetir el abierto ni series por capítulo. Orden: más géneros en común primero, luego agregados más recientemente.
- Sin géneros (título sin datos de TMDB): títulos de la misma categoría del proveedor, más recientes primero.
- Si no hay ninguno, la fila no se muestra.

Reparto clicable:

- `TmdbCastMember` suma el `id` de TMDB de la persona.
- Al tocar un actor se abre `/persona/:id`, dentro del marco con menú: foto, nombre y una grilla "En tu lista" con las películas y series del catálogo en las que actúa.
- IPC nuevo `tmdb:personTitles({personId})`: main pide `/person/{id}` con `append_to_response=combined_credits` en es-MX (trae también nombre y foto) por la misma cola, lo guarda 7 días en `library.db` (tabla nueva `tmdb_person_cache`) y cruza los `id` de TMDB de los créditos de actuación con los títulos ya enriquecidos de la caché. Sin clave de TMDB o con 401, la pantalla lo dice.

### Out of Scope

- Recomendaciones de TMDB y sinopsis o duración por capítulo.
- Títulos donde el actor aparece que aún no se enriquecieron: aparecen cuando la pasada de fondo de TMDB llega a ellos.
- Marcar capítulos como vistos a mano.

### Riesgos

- El fondo en `original` pesa entre 1 y 3 MB; se pide solo al abrir la ficha y Chromium lo guarda en caché.
- "Parecidas" depende de los géneros de TMDB; mientras el catálogo no esté enriquecido, cae a la categoría del proveedor.
- Limpiar títulos depende del formato del proveedor; si no reconoce el patrón, deja el nombre como viene.
- La posición guardada usa el `id` del capítulo, que cambia al actualizar la lista hasta C07: después de actualizar, "Continuar" puede volver al primer capítulo.

### Verificación

- `npm run typecheck`, `npm run lint`, `npm test`, cobertura sin bajar; `ci-local.sh` y `ci-windows.sh` en verde.
- Tests: limpieza de títulos con nombres reales del proveedor; elección de Continuar o Siguiente; `catalog:related` con y sin géneros; `tmdb:personTitles` con caché, 401 y cruce; ficha de película y serie con las secciones en orden.
- Revisión por un agente que no implementó.
- Prueba de la persona en Windows con "Enemigo público" y "Avatar: La leyenda de Aang" (ver `tasks.md`, sección 10).

## Ampliación: fichas v2 (2026-12-12)

**Estado:** APROBADA por la persona el 2026-12-12 tras ver las maquetas ("Me gustan las maquetas y sí, marcar como vista. Súper bueno"). Sale de su prueba del instalador `57f123a` y de capturas de Plex como referencia de estructura (no de aspecto).

### Evidencia

| Pedido de la persona | Situación en `57f123a` |
|---|---|
| La cabecera debe ocupar la pantalla; "no tiene sentido mostrar solo un pedazo" | Caja de texto de unos 780 px y póster de 176 px; las tarjetas de "Más como esta" quedan del mismo tamaño que el póster |
| "Hay un pequeño resumen y nada más" | Solo sinopsis, géneros, año, duración y nota |
| El tráiler "me manda a YouTube por fuera; debiera reproducirlo aquí adentro o no hacerlo" | `app:openTrailer` abre el navegador |
| Orden: capítulos, información y reparto, y similares abajo | Similares antes del reparto |
| Series con muchas temporadas (Yellowstone) | Una fila de capítulos con pestañas; nombres del proveedor |

### Scope

Cabecera (película y serie):

- Ocupa toda la altura visible del área de contenido al entrar. Póster de unos 300 px de alto (TMDB `w500`), título más grande.
- Película: frase promocional (`tagline`), año, duración, clasificación por edad, nota con cantidad de votos, géneros, sinopsis.
- Serie: años (inicio–fin), estado (En emisión / Finalizada), temporadas, capítulos, clasificación por edad, nota con votos, géneros, sinopsis.
- Clasificación por edad: la de Chile si TMDB la tiene, si no la de Estados Unidos.
- Bajo el póster: "En progreso — T{s} · E{e}" o "Vista". En el póster de una serie, la cantidad de capítulos sin ver o ✓ si están todos vistos.
- Botones: Reproducir / Continuar, Tráiler, Favoritos y Marcar como vista.

Información (al bajar):

- Película: dirección, guion, estreno, país, título original e idioma original.
- Serie: creadores, cadena, estado, país, título original e idioma original.
- "Reparto y equipo": el reparto y, al final, dirección (película) o creadores (serie).
- Un dato que TMDB no tiene no se muestra.
- Todo sale de la misma consulta de la ficha (`append_to_response` con `credits`, `videos` y `release_dates` o `content_ratings`). Los detalles guardados sin estos campos se vuelven a pedir una vez, como el reparto sin `id`.

Orden:

- Película: cabecera, información con reparto y equipo, "Títulos similares".
- Serie: cabecera, temporadas (o capítulos si tiene una sola), información con reparto y equipo, "Títulos similares".
- "Títulos similares" reemplaza a "Más como esta" y "Series parecidas", con tarjetas más chicas que hoy (unos dos tercios).

Temporadas:

- Serie con más de una temporada: fila de pósteres de temporada (de TMDB; sin póster, el de la serie) con "Temporada N", "N capítulos" y ✓ si están todos vistos, o la cantidad sin ver. La temporada 0 (especiales) va al final.
- Al tocar una, se abre la página de la temporada `/content/series/:id/temporada/:n`, dentro del marco con menú.
- Serie con una sola temporada: la fila de capítulos actual, directo en la ficha.

Página de temporada:

- Cabecera compacta: póster de la temporada, enlace a la serie, nombre de la temporada (de TMDB, o "Temporada N"), año, capítulos y vistos, sinopsis de la temporada, botón Continuar o Reproducir de esa temporada, Marcar temporada como vista y saltos a las otras temporadas.
- Grilla con todos los capítulos: imagen, nombre, "Capítulo N", duración o minutos que quedan, barra de progreso, ✓ y marcar como visto.
- Nombre, imagen, duración y sinopsis por capítulo de TMDB: IPC nuevo `tmdb:season({seriesId, season})` en main, una consulta `/tv/{id}/season/{n}` en es-MX con `append_to_response=credits` por la misma cola, guardada 7 días en `library.db` (tabla nueva `tmdb_season_cache`). Se cruza por número de capítulo. Un nombre genérico de TMDB ("Episodio 3") o un capítulo que TMDB no tiene usa el nombre del proveedor limpio.
- Al final, el reparto de la temporada.

Marcar como vista:

- Película, capítulo, temporada y serie. Marcar como visto guarda la marca; desmarcar borra la marca y la posición guardada.
- Lo marcado cuenta como visto al 100 % para Continuar, Siguiente, ✓ y contadores.
- Se guarda junto a las posiciones de reproducción (IndexedDB `lux-playback`), con la misma clave `${type}:${id}`. Hereda el límite de C07: al actualizar la lista cambian los `id`.

Tráiler dentro de la app:

- Botón Tráiler abre una ventana dentro de la app con el reproductor incrustado de YouTube (`youtube-nocookie.com/embed/<id>`); cerrar con ✕ o Esc. La política de contenido permite solo ese origen en `frame-src`. Se elimina `app:openTrailer`: la app ya no abre el navegador.
- Prueba en Windows con tráileres reales. Si YouTube no deja reproducirlos dentro de la app (errores 150/152/153) de forma confiable, se quita el botón Tráiler. Si un tráiler puntual falla, la ventana lo dice y se cierra.

### Out of Scope

- Reseñas de usuarios de TMDB (casi todas en inglés), notas de IMDb o Rotten Tomatoes (TMDB no las da) y "Más formas de ver".
- Sincronizar lo visto entre equipos.

### Riesgos

- El reproductor incrustado de YouTube puede no funcionar en Electron; por eso se prueba antes y hay salida sin botón.
- `tmdb:season` suma una consulta por temporada abierta; queda en caché 7 días.
- Marcas de visto por `id` hasta C07.

### Verificación

- Gates, cobertura sin bajar, `ci-local.sh` y `ci-windows.sh` en verde.
- Tests: datos nuevos de la ficha con y sin caché vieja; clasificación por edad Chile/EE. UU.; `tmdb:season` con caché, nombres genéricos y cruce; marcar y desmarcar en película, capítulo, temporada y serie; Continuar con marcas; orden de secciones; página de temporada; ventana del tráiler y política de contenido.
- Revisión por un agente que no implementó.
- Prueba de la persona (ver `tasks.md`, sección 11).
