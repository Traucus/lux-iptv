# Tasks: C14a Catalog Navigation

## 0. Apertura

- [x] 0.1 Recorrido de pantallas en Windows (2026-12-11) y alcance elegido por la persona
- [x] 0.2 C04 en pausa; política del paquete solo con la spec
- [ ] 0.3 Aprobación de la spec por la persona
- [ ] 0.4 Política con las rutas de producto

## 1. Datos (main)

- [ ] 1.1 Tests que fallan: migración `0005`, `provider_added_at` desde Xtream, orden por fecha, favoritos
- [ ] 1.2 Migración `0005` (`provider_added_at` y `favorites`) con su down
- [ ] 1.3 Ingesta: fecha del proveedor en `M3UEntry` opcional y en `persist.ts`
- [ ] 1.4 `catalog:list` con `sort` (recent, name, year), `year` y `quality`; año y calidad derivados del nombre
- [ ] 1.5 IPC `favorites:*` con Zod, preload y `api.ts`

## 2. Marco y filas

- [ ] 2.1 Tests que fallan: menú fijo, ficha con menú, filas sin barra
- [ ] 2.2 `AppShell` como ruta de diseño; las páginas dejan de armar su `Sidebar`
- [ ] 2.3 Menú en español, icono de Series y entrada Favoritos
- [ ] 2.4 Un solo componente de fila con flechas; Inicio deja `ContentCarousel`

## 3. Inicio

- [ ] 3.1 Tests que fallan: banner rotativo, mezcla de tipos, filas nuevas
- [ ] 3.2 Banner con 5 candidatos, 8 s, pausa e indicadores
- [ ] 3.3 Filas: Continuar viendo, Películas y Series agregadas recientemente, Favoritos, Canales

## 4. Secciones

- [ ] 4.1 Tests que fallan: búsqueda en main, categoría, año, calidad, limpiar
- [ ] 4.2 Barra de herramientas y lista de categorías en En vivo, Películas y Series
- [ ] 4.3 Grilla paginada de a 60
- [ ] 4.4 Agrupación de calidades de canales

## 5. Favoritos y fichas

- [ ] 5.1 Tests que fallan: alternar, pantalla, persistencia tras refresh
- [ ] 5.2 Botón en fichas y tarjeta de canal; pantalla Favoritos
- [ ] 5.3 Fichas dentro del marco, sin textos repetidos

## 6. Idioma

- [ ] 6.1 Textos fuera del reproductor en español; tests actualizados

## 7. Cierre

- [ ] 7.1 typecheck, lint, test y cobertura
- [ ] 7.2 Revisión independiente
- [ ] 7.3 Commit, `ci-local.sh`, `ci-windows.sh`, instalador
- [ ] 7.4 Prueba de la persona: actualizar la lista; menú fijo al bajar en todas las pantallas y en la ficha; banner rota entre lo último agregado; filas de Inicio con flechas; buscar, ordenar y filtrar en las tres secciones; lista de categorías; un canal con varias calidades en una tarjeta; agregar y quitar favoritos y verlos tras reiniciar y actualizar la lista; todo en español
- [ ] 7.5 Retomar la prueba de C04 (tasks 7.4 de `player-video-surface`)
