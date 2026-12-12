# Proposal: C14a Catalog Navigation

**Estado:** BORRADOR, pendiente de aprobación de la persona. Alcance elegido por la persona el 2026-12-11. Adelanta parte de C14 y la decisión B del 2026-11-30 (interfaz en español). C04 queda en pausa hasta la prueba de la persona.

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

## Scope

### In Scope

Marco de la app:

- Un único marco con el menú lateral fijo para Inicio, En vivo, Películas, Series, Favoritos, Guía, Ajustes, las fichas y "Ver todo". Solo se desplaza el contenido. El reproductor sigue a pantalla completa, sin menú.
- Menú en español: Inicio, En vivo, Películas, Series, Favoritos, Guía, Ajustes. Icono nuevo para Series (pantalla con capas) y un corazón para Favoritos.

Inicio:

- Banner que rota cada 8 s entre las 5 películas y series agregadas más recientemente por el proveedor que tengan imagen, con puntos para elegir y pausa con el mouse encima.
- Filas: Continuar viendo, Películas agregadas recientemente, Series agregadas recientemente, Favoritos (si hay) y Canales.
- Todas las filas de la app con el mismo desplazamiento: flechas al pasar por el borde y sin barra.

Fecha de alta del proveedor:

- Columna nueva `provider_added_at` en películas, series y canales (migración `0005`). Se llena con `added` de Xtream (películas y canales) y con `last_modified` de series cuando viene. En M3U queda vacía.
- "Agregadas recientemente" ordena por `provider_added_at` descendente y, sin fecha, por orden de importación (`id` descendente). Hay que actualizar la lista una vez para tener las fechas.

En vivo, Películas y Series:

- Barra superior con buscador, orden (Agregadas recientemente, A–Z, Año) y filtros por año y por calidad (4K, FHD, HD, SD; En vivo también HQ y LQ).
- Lista de categorías en texto a la izquierda del contenido; al elegir una, se ve su grilla completa.
- Sin búsqueda, filtro ni categoría elegida se ven las filas por categoría, como hoy. Con cualquiera de ellos, una grilla que carga más al llegar al final.
- La búsqueda abarca toda la sección, no solo lo cargado.
- Año: el campo del proveedor o, si falta, un año entre paréntesis en el nombre. Calidad: etiqueta en el nombre (`4K`, `UHD`, `FHD`, `1080`, `HD`, `720`, `HQ`, `LQ`, `SD`).

Canales con varias calidades:

- En una categoría, las entradas que solo difieren por la etiqueta de calidad o por un sufijo `op2`/`op3` se muestran como una tarjeta. La tarjeta muestra las calidades como botones; un clic en la tarjeta abre la mejor (4K > FHD > HD > HQ > SD > LQ).
- El reproductor no cambia: anterior y siguiente siguen la lista del proveedor.

Favoritos:

- Tabla `favorites` (migración `0005`) e IPC `favorites:list`, `favorites:toggle` y `favorites:has`, validados con Zod.
- Se guardan por tipo y nombre, no por `id`, porque hoy los `id` cambian al actualizar la lista (C07). C07 los pasa a la identidad estable.
- Botón en la ficha de película y serie y en la tarjeta de canal. Pantalla Favoritos con tres filas: canales, películas y series.

Fichas:

- Dentro del marco con menú. Textos en español. Sin el grupo ni el aviso de TMDB repetidos; el aviso, si no hay datos, una vez y en español.

Idioma:

- Toda la interfaz fuera del reproductor en español: menú, Inicio, secciones, fichas, "Ver todo", Guía, Ajustes, estados vacíos y errores. El reproductor ya lo está.

### Out of Scope

- Guía de TV: no se consulta la EPG ni se arregla "No programme" (C15). Solo cambia el idioma.
- Datos de TMDB, géneros y filtro por género (C13).
- Identidad estable y credenciales (C07); refresh en dos fases (C08); cambio de base a `better-sqlite3` (C06). La migración `0005` se escribe para sql.js y se porta en C06.
- Navegación por teclado y control remoto (C17).
- Ocultar canales o categorías (R13) y vistos recientemente (R17).

## Riesgos

- Rendimiento: hay categorías con cientos de títulos y la grilla de "Ver todo" no está virtualizada. Se pagina de a 60 desde main; la virtualización completa queda en C14.
- Agrupar calidades depende de cómo nombra el proveedor; un nombre raro queda como tarjeta suelta, sin perder el canal.
- Favoritos por nombre: dos títulos con el mismo nombre y tipo comparten favorito hasta C07.

## Verificación

- `npm run typecheck`, `npm run lint`, `npm test`, cobertura sin bajar; `ci-local.sh` y `ci-windows.sh` en verde.
- Tests de componentes para el marco fijo, el banner, la barra de herramientas y la agrupación; tests de main para el orden por fecha, la migración y los favoritos.
- Revisión por un agente que no implementó.
- Prueba de la persona en Windows, con la lista actualizada (ver `tasks.md`).
