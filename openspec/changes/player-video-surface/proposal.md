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

## Ampliación del 2026-12-01: reconexión, cambio de canal, idioma e Info

**Aprobación:** la persona respondió "oka los 3" (reconexión, 3 intentos, mensajes en español) y pidió "poder cambiarse entre canales, y poder navegar entre otras subcategorias". Después confirmó recordar el idioma y el botón Info dentro de este alcance. Esto adelanta parte de C11 (canal de eventos, reconexión y reintento) a C04, que sigue siendo el único paquete abierto.

### Evidencia

`playback.log` del 2026-12-01, leído con permiso. En vivo 2700 (Warner Channel) abrió y se reprodujo 40 s. A las 03:46:49 el proveedor respondió `HTTP error 404` al recargar la lista HLS (`hls: Failed to reload playlist 0`, dos veces). mpv gastó lo que tenía cargado y a las 03:47:06 escribió `event end-file reason=0 error=0`. Los 12 minutos siguientes, el estado fue `core-idle=yes` y la pantalla siguió en negro con "Pause". El addon solo escribe el `end-file` en el registro (`addon.cc`, `record_event`): ni el motor ni la interfaz se enteran. Otros dos canales en vivo (7509 y 7515) fallaron al abrir con `HTTP error 404`, y la interfaz mostró "libmpv failed to open".

### In Scope

Fin de la reproducción:

- El addon guarda el último `end-file` que llega después de abrir (motivo y código) y lo entrega con un método nuevo. `play` y `stop` lo borran. Los `end-file` de `stop` y de una nueva apertura no cuentan.
- `player:getStatus` agrega `ended: null | 'eof' | 'error'` y `stalled: boolean`. `stalled` vale `true` cuando, con el contenido abierto, `paused-for-cache` o `core-idle` siguen activos durante 15 s sin que la persona haya pausado.

Recuperación (la conduce la interfaz):

- **En vivo**, `ended` distinto de `null` o `stalled` dispara la reconexión: vuelve a llamar a `player:play` con el mismo contenido, hasta 3 intentos separados por 2, 4 y 8 s. Mientras tanto se muestra "Reconectando… (intento N de 3)". Si se recupera, el contador vuelve a cero. Si los 3 fallan: "Se perdió la señal del canal", con **Reintentar** y **Volver**.
- **Película o episodio** con `ended = 'eof'`: el reproductor sale como con Volver, salvo que la tarjeta de siguiente episodio ya esté en curso (no cambia su lógica actual). Con `ended = 'error'` o `stalled`: "Se cortó la reproducción", con **Reintentar** (reabre y vuelve a la última posición conocida) y **Volver**.
- **Falla al abrir** (`libmpv-open-failed`): "No se pudo abrir. Puede que el canal o el video no esté disponible en el proveedor", con **Reintentar** y **Volver**. En vivo, la apertura fallida no reintenta sola: un 404 al abrir no se arregla esperando.
- Los mensajes nuevos van en español, aunque el resto del reproductor siga en inglés hasta R10. El texto técnico deja de mostrarse.
- No cambia ninguna opción de red de mpv. El registro muestra que la red pasa por libcurl (`curl v: Opening`), así que es probable que `stream-lavf-o` con `reconnect` no actúe, pero no está comprobado. Se decide cuando haya evidencia.

Cambio de canal (solo en vivo):

- Botones **Canal anterior** y **Canal siguiente** en el OSD, y las teclas ↑ y ↓. Recorren la categoría del canal actual, en el orden de `catalog:list` y en forma circular. Cambiar de canal reemplaza la entrada del historial, para que Volver siga llevando a donde estaba la persona.
- Botón **Canales**: abre un panel a la derecha con los canales de la categoría actual y, arriba, un selector con las categorías (`catalog:groups`). Elegir otra categoría muestra sus canales sin cortar lo que se reproduce; elegir un canal lo reproduce. Escape o el mismo botón lo cierran.
- Con el panel abierto, el video se achica al espacio libre a la izquierda (modo de superficie nuevo, `panel`). La interfaz no se puede dibujar sobre la ventana nativa del video.
- Se reutilizan `catalog:list` (con `groupTitle`, hasta 1000) y `catalog:groups`. No hay IPC de catálogo nuevo.

Idioma recordado:

- Al elegir una pista de audio o de subtítulos que trae idioma, la interfaz guarda ese idioma en `localStorage` (`lux.player.audioLang`, `lux.player.subtitleLang`). Elegir "Off" en subtítulos guarda que no se quieren.
- `player:play` recibe esos idiomas opcionales y el motor los pasa como `alang` y `slang` (o `sid=no`) antes de abrir. Si el contenido no trae ese idioma, mpv elige como hoy.

Info:

- Botón **Info** en el OSD: un recuadro con velocidad de descarga, segundos cargados, resolución, códec de video, decodificación por hardware y cuadros perdidos. Se actualiza cada segundo con un IPC nuevo, `player:getStats`, que lee propiedades de mpv. No muestra direcciones ni datos de la cuenta. Tampoco muestra RAM: no ayuda a saber si el corte es de la red o del proveedor.

### Out of Scope

- Controles que flotan sobre el video (R11): requieren una ventana transparente encima de la ventana nativa. Se decide aparte.
- Guía de programación y "ahora / después" (C15). Favoritos, ocultar, buscador y vistos recientemente (catálogo).
- Cambiar automáticamente a otra fuente del mismo canal.
- Navegación por teclado entre los controles (C17). Solo se agregan ↑ y ↓ para cambiar de canal.

### Riesgos

| Riesgo | Mitigación |
|---|---|
| Reconectar en bucle contra un proveedor que limita conexiones | 3 intentos con espera creciente y después se detiene. `stop` antes de cada intento |
| `stalled` confunde una pausa de la persona con un corte | Solo cuenta con `pause=no` y el contenido abierto |
| Un `end-file` viejo dispara una reconexión falsa | El addon lo borra en `play` y `stop`, y descarta los que no siguen a una apertura exitosa |
| El panel deja poco espacio al video en ventanas angostas | Ancho fijo del panel. Por debajo de 900 px CSS, el panel oculta el video (modo oculto existente) |

## Ampliación del 2026-12-08: formato de los canales en vivo

**Aprobación:** la persona eligió "Automático y ajuste" y aprobó el plan el 2026-12-08.

### Evidencia

Su prueba de `2416b0c` funcionó (reconexión, cambio de canal), pero tres canales se cortaron cuatro veces. En `playback.log`: el proveedor respondió 404 al recargar la lista HLS, FFmpeg la pidió dos veces en el mismo instante, dio la lista por terminada (`EOF reached`) con unos 19 s aún cargados y la reconexión tardó 4 a 5 s.

### In Scope

- En direcciones Xtream de canales en vivo, probar MPEG-TS (`.ts`, conexión continua sin lista) con respaldo a HLS. La dirección guardada no cambia.
- Ajuste Automático / MPEG-TS / HLS dentro del panel Info. Una preferencia manual también tiene respaldo: así un canal nunca queda sin abrir por el ajuste.
- La app recuerda por canal qué formato abrió. Un resultado HLS vence a las 24 h, para que un fallo pasajero de MPEG-TS no quede fijo.
- El primer reintento de la reconexión pasa a ser inmediato.
- Addon: `play` admite un límite de apertura (10 s para MPEG-TS). Al vencer detiene esa carga, para que no empiece a sonar después. No sirve `network-timeout` de mpv: el smoke en Windows mostró que un servidor mudo seguía abierto a los 30 s.

### Riesgos y límites

- No está comprobado que el proveedor entregue MPEG-TS ni que corte menos. Lo decide la prueba de la persona.
- Durante la reproducción en MPEG-TS, un servidor que deje de enviar datos lo detecta la espera de 15 s que ya existe (`stalled`).
- Un canal sin MPEG-TS cuyo servidor no responda tarda hasta 10 s más en la primera apertura.
- Si MPEG-TS abre pero se corta una y otra vez, el automático no cambia a HLS; queda el ajuste manual. La reconexión no tiene tope en ese caso: espera 2 s antes de cada nuevo intento.
- Cada intento de reconexión puede probar las dos direcciones. Con un servidor que no responde, "Se perdió la señal" puede tardar cerca de 2 minutos.
- Sin reproducir (mecanismo anterior a este cambio): un aviso de mpv de la apertura anterior que llegue tarde podría contarse para la nueva; ahora un falso fallo haría probar el otro formato.

## Ampliación del 2026-12-09: reintento en películas y series

**Aprobación:** la persona respondió "si aplicalo" a la propuesta de los tres arreglos, con el reintento también en canales que no abren.

### Evidencia

Informó que una serie no cargó y no se reintentó sola. En `playback.log`: el proveedor respondió 404, el episodio terminó con error un segundo después de abrir y el segundo intento (con el botón) funcionó. Leyendo el código: tras un corte se seguía guardando la posición 0, y un corte informado como `eof` cerraría el reproductor.

### In Scope

- Reintento automático (3 veces) cuando una película o episodio se corta, y cuando cualquier contenido no abre. Sustituye "la apertura fallida no reintenta sola" y el aviso inmediato de corte.
- No pisar la posición guardada tras un corte; un `eof` lejos del final se trata como corte.

### Riesgos y límites

- Un contenido que no existe tarda al menos 12 s más en mostrar el aviso; con un servidor mudo, bastante más. Volver está disponible durante los reintentos.
- Un archivo cuya duración declarada sea más de 60 s mayor que la real se trataría como cortado al terminar: 3 reintentos y aviso.
- No está comprobado que mpv informe `eof` en un corte de película; se vio con canales HLS.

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
