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

## Controles afectados

Ninguno. Política con rutas del paquete.

## Risks

| Riesgo | Mitigación |
|---|---|
| El mouse sobre la ventana nativa no llega a la aplicación y el OSD no reaparece | Ventana deshabilitada (Windows entrega el mouse a la ventana padre) y `input-cursor=no`. El teclado también muestra el OSD. Lo confirma la persona |
| mpv no repinta bien al ocultar o cambiar el tamaño | Se reutiliza el tamaño 0×0 que ya se usaba. Lo confirma la persona |
| El smoke no cubre la imagen | Cubre pistas y propiedades; posición, escala y dibujo los prueba la persona |

## Verificación

1. Linux: tipos, lint, tests y cobertura sin bajar.
2. Windows: CI local verde, incluido `player-controls`.
3. Persona (FA-17, FA-03): listas y cambio de audio, subtítulo y formato; subtítulo desde archivo con ruta no ASCII; OSD que reaparece al mover el mouse sobre el video; teclado después de hacer clic en el video; maximizar, pantalla completa sobre la barra de tareas y salida; escalas 100, 125, 150 y 200 % y cambio de monitor. Lo no probado queda PARCIAL.

## Rollback

Un commit de producto; se revierte entero.
