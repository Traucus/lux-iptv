# Tasks: C14a Catalog Navigation

## 0. Apertura

- [x] 0.1 Recorrido de pantallas en Windows (2026-12-11) y alcance elegido por la persona
- [x] 0.2 C04 en pausa; política del paquete solo con la spec
- [x] 0.3 TMDB sumado al paquete por pedido de la persona (2026-12-11)
- [x] 0.4 Aprobación de la spec por la persona (2026-12-11, "Sí, apruebo")
- [x] 0.5 Política con las rutas de producto

## 1. Datos del catálogo (main)

- [ ] 1.1 Tests que fallan: migración `0005`, fechas de Xtream, año y calidad, orden por fecha, guardado tras migrar
- [ ] 1.2 Migración `0005` con su down; cálculo al arrancar de las filas previas
- [ ] 1.3 Ingesta: fecha del proveedor, año y calidad
- [ ] 1.4 `catalog:list` con orden, año, calidad y género; `catalog:facets`

## 2. Biblioteca y favoritos (main)

- [ ] 2.1 Tests que fallan: `library.db`, guardado, favoritos que sobreviven al refresh
- [ ] 2.2 `library.db` y `favorites:*` con Zod, preload y `api.ts`

## 3. TMDB en main

- [ ] 3.1 Tests que fallan: corpus de nombres, coincidencia, 429, sin red, 401, idioma, caché
- [ ] 3.2 Preprocesador, cliente, coincidencia, cola y caché en main
- [ ] 3.3 Enriquecimiento en las lecturas del catálogo; pasada de fondo
- [ ] 3.4 `tmdb:details` y `app:openTrailer`; quitar `tmdb:getKey`
- [ ] 3.5 Borrar el enriquecimiento del renderer (worker, controlador, cliente, preprocesador, IndexedDB de enriquecimiento) y sus tests

## 4. Marco y filas

- [ ] 4.1 Tests que fallan: menú fijo, ficha con menú, filas sin barra
- [ ] 4.2 `AppShell` como ruta de diseño; las páginas dejan de armar su `Sidebar`
- [ ] 4.3 Menú en español, icono de Series y entrada Favoritos
- [ ] 4.4 Un solo componente de fila con flechas

## 5. Inicio

- [ ] 5.1 Tests que fallan: banner rotativo, mezcla de tipos, filas nuevas
- [ ] 5.2 Banner y filas

## 6. Secciones

- [ ] 6.1 Tests que fallan: búsqueda en main, categoría, año, calidad, género, limpiar
- [ ] 6.2 Barra de herramientas, lista de categorías y grilla paginada
- [ ] 6.3 Agrupación de calidades de canales

## 7. Favoritos y fichas

- [ ] 7.1 Tests que fallan: alternar, pantalla, ficha con reparto y tráiler
- [ ] 7.2 Botones de favoritos y pantalla Favoritos
- [ ] 7.3 Fichas dentro del marco, con datos de TMDB y sin textos repetidos

## 8. Idioma

- [ ] 8.1 Textos fuera del reproductor en español; Ajustes con cambiar y borrar la clave y la atribución

## 9. Cierre

- [ ] 9.1 typecheck, lint, test y cobertura
- [ ] 9.2 Revisión independiente
- [ ] 9.3 Commit, `ci-local.sh`, `ci-windows.sh`, instalador
- [ ] 9.4 Prueba de la persona: actualizar la lista; menú fijo al bajar en todas las pantallas y en la ficha; banner que rota entre lo último agregado; filas de Inicio con flechas; buscar, ordenar y filtrar (año, calidad, género) en las secciones; lista de categorías; canal con varias calidades en una tarjeta; favoritos tras reiniciar y actualizar; fichas con fondo, sinopsis en español, reparto y tráiler; todo en español
- [ ] 9.5 Retomar la prueba de C04 (tasks 7.4 de `player-video-surface`)
