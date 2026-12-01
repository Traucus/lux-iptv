# Proposal: C04 Player Video Surface

**Estado:** APROBADA por fase el 2026-11-30 ("Autorizo la fase 1"). Sigue el plan (`docs/planning/PLAN-REMEDIACION.md`, C04).

## Intent

Que los controles del reproductor funcionen y se entiendan en Windows.

## Evidencia

La persona probó el instalador de C03 el 2026-11-30: no pudo cambiar audio (canales, series ni películas), subtítulo ni tamaño de pantalla, y los iconos no se entendían. En el código:

| Síntoma | Causa | Certeza |
|---|---|---|
| Tamaño de pantalla | El botón solo cambia el CSS de un `div` vacío; mpv no recibe nada | Confirmada en el código |
| Audio y subtítulos | Las listas se dibujan dentro de la barra inferior (unos 112 px). Por altura entra como mucho una fila: la pista ya activa, u "Off" | Probable; se confirma en Windows |
| Subtítulo desde archivo | Usa `File.path`, que no existe desde Electron 32 | Confirmada |
| Pista marcada | Se compara el índice de la lista con el `aid` de mpv | Confirmada |
| Video con márgenes y DPI | El addon fija 88 y 168 px físicos; el OSD usa px CSS | Confirmada en el código |
| Iconos | Retroceder y avanzar usan el dibujo de anterior y siguiente | Confirmada |
| Título | "Content Title" fijo | Confirmada |

## Scope

### In Scope

Superficie:

- Un IPC `player:setSurface({x,y,width,height,visible})` en píxeles físicos (`getBoundingClientRect × devicePixelRatio`), que reemplaza a `player:setEmbedVisible`. Se actualiza al cambiar el tamaño, la escala o la pantalla completa. El addon deja de calcular 88 y 168.
- Con el OSD visible, el video ocupa el espacio entre las bandas (D-14). Con el OSD oculto, ocupa toda la ventana.
- Oculta para listas, diálogo de reanudar, error y diagnóstico. Reducida para la tarjeta de siguiente episodio. Antes de que la interfaz mande un rectángulo, está oculta.
- La ventana nativa queda deshabilitada y mpv sin entrada propia, para que mouse y teclado sigan en la aplicación.

Controles:

- Audio y subtítulos: la marca sale de la pista que mpv informa como seleccionada. Si el cambio falla, se avisa.
- Formato: Original, 16:9, 4:3 y Zoom, con `video-aspect-override` y `panscan`. El valor inicial es Original.
- Subtítulo externo con `dialog.showOpenDialog` en main (`player:pickSubtitle`, que reemplaza a `player:addSubtitle`). La interfaz ya no envía rutas.
- Listas grandes, centradas en el reproductor. El OSD no se oculta mientras hay una abierta.
- Iconos nuevos, dibujados en el proyecto (sin dependencias), con texto bajo cada botón y `title`. Estado deshabilitado visible.
- +10 s deshabilitado en vivo, igual que −10 s.
- Botón para entrar y salir de pantalla completa; Escape sale. Si hay una lista abierta, Escape solo la cierra.
- Volver sale de pantalla completa y regresa a la pantalla anterior o, si no hay, a la lista de ese tipo. Pasar al siguiente episodio no apila historial.
- Título real del contenido (`player:getSource` entrega `title`).

Verificación:

- Chequeo `player-controls` en `--smoke-test`: con el motor del producto y la libmpv empaquetada abre un audio generado, agrega una segunda pista y un subtítulo con ruta no ASCII, cambia audio, subtítulo y formato, y lee en mpv que cada cambio quedó aplicado. Usa salida nula y la carpeta temporal del smoke.

### Out of Scope

- Eventos de mpv, reconexión y estado "recuperando" (C11). Ese estado no se alcanza hoy; la superficie reducida para su indicador se hace allí.
- Flujo de reanudar (C12). Aquí solo se oculta el video mientras el diálogo está abierto.
- Protocolos, cabeceras, logs y carga de la DLL (C05).
- Navegación por teclado entre controles (C17).
- Pantallas de catálogo (C14).
- Idioma de la interfaz: los textos nuevos siguen en inglés, como el resto del reproductor.

## Alcance agregado tras la prueba (2026-11-30)

La persona informa que muchos canales, series y películas no se ven y que otros se congelan antes de 2 segundos. La causa no se puede determinar leyendo el código. Hipótesis sin confirmar: las opciones `reconnect` de `stream-lavf-o`; el motor de red libcurl que trae esta `libmpv`; rechazo o límite de conexiones del proveedor; decodificación o salida de video.

Se agrega un registro de diagnóstico. Adelanta los logs redactados y `terminal=no` de C05, y la escucha de mensajes de mpv que C11 necesita:

- mpv no imprime nada en consola; entrega sus mensajes a la app, que cada segundo los guarda junto con el estado de la reproducción en `logs/playback.log` dentro de la carpeta de datos.
- Del texto de mpv solo se escriben números y palabras de diagnóstico de una lista cerrada (`playback-vocabulary.ts`); el resto se oculta. Antes se ocultan los datos de la cuenta reproducida, por si coinciden con una palabra o un número. Las líneas con etiquetas o pistas del contenido se descartan. La primera versión intentaba detectar lo sensible y la revisión demostró que filtraba servidores, IPv6, rutas, nombres de contenido y contraseñas con espacios.
- Riesgo que queda: un dato de **otro** servidor que sea solo un número, o una palabra de la lista, y que mpv escriba como palabra suelta (dentro de una dirección o una ruta queda oculto); y fragmentos sueltos de un título formados por palabras comunes o números, en un mensaje que no se reconozca como descripción del contenido. No son garantías sobre el nombre del contenido.
- Si se sale del reproductor mientras abre, el bloque del registro termina sin la línea `open ok=`.
- Los mensajes se guardan antes de consultar el estado, y el estado no se consulta mientras el contenido abre. La consulta es síncrona: si mpv se bloquea puede detener la aplicación; los mensajes anteriores quedan guardados.
- Fuera de este cambio (C05): `ipc/handlers/ingest.ts` sigue imprimiendo en consola la dirección del servidor o de la lista al ingerir. No va al registro.
- El archivo se limita en tamaño y conserva una sola copia anterior.
- La consola de la app deja de mostrar la dirección reproducida.

No cambia ninguna opción de red ni de decodificación: primero hay que ver qué falla.

## Controles afectados

Ningún control se apaga ni se relaja. Durante el paquete se agregó a la política `src/renderer/hooks/useIdleOSD.ts`, tras la revisión.

## Límites conocidos

- El smoke abre solo audio: demuestra que mpv guarda las opciones de formato, no que la imagen cambie. Tampoco llama a `setSurface`, porque no crea ventana.
- Es probable (no comprobado) que mpv acepte sin error un número de pista inexistente o una pista que luego no puede decodificar. En ese caso no habría aviso; la marca de la lista sigue lo que informa mpv.
- La tarjeta de siguiente episodio reaparece después de "Dismiss" y, cuando su cuenta llega a cero, **reproduce el siguiente episodio**: la persona no puede cancelarlo (puede salir del reproductor). La lógica ya estaba antes; ahora la tarjeta se ve. Se corrige en C12, como dice el plan.
- Sin comprobar: la barra de menú que muestra la tecla Alt podría desplazar la página sin desplazar el video. Va en la prueba de la persona.

## Risks

| Riesgo | Mitigación |
|---|---|
| El mouse sobre la ventana nativa no llega a la aplicación y el OSD no reaparece | Ventana deshabilitada (Windows entrega el mouse a la ventana padre) y `input-cursor=no`. El teclado también muestra el OSD. Lo confirma la persona |
| mpv no repinta bien al ocultar o cambiar el tamaño | Para ocultarla, la ventana se estaciona fuera del área visible a 640×360, sin tamaño 0×0. No está probado en pantalla; lo confirma la persona |
| El smoke no cubre la imagen | Cubre pistas y propiedades; posición, escala y dibujo los prueba la persona |

## Verificación

1. Linux: tipos, lint, tests y cobertura sin bajar.
2. Windows: CI local verde, incluido `player-controls`.
3. Persona (FA-17, FA-03): listas y cambio de audio, subtítulo y formato; subtítulo desde archivo con ruta no ASCII; OSD que reaparece al mover el mouse sobre el video; teclado después de hacer clic en el video; maximizar, pantalla completa sobre la barra de tareas y salida; escalas 100, 125, 150 y 200 % y cambio de monitor. Lo no probado queda PARCIAL.

## Rollback

Un commit de producto; se revierte entero.
