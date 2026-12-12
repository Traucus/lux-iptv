# Tasks: C04 Player Video Surface

## 1. Superficie

- [x] 1.1 Tests que fallan
- [x] 1.2 Addon: rectángulo guardado en la sesión, ventana deshabilitada, mpv sin entrada; sin 88/168
- [x] 1.3 Motor, binding, IPC `player:setSurface`, preload y API
- [x] 1.4 Hook del renderer que mide y envía el rectángulo; modos completo, bandas, reducido y oculto

## 2. Controles

- [x] 2.1 Pistas: estado real de mpv, resultado de cada cambio y aviso de error
- [x] 2.2 Formato de pantalla en mpv
- [x] 2.3 Subtítulo con diálogo nativo
- [x] 2.4 Iconos con texto, listas grandes, deshabilitados, ±10 s en vivo
- [x] 2.5 Pantalla completa, Escape, Volver y título real

## 3. Verificación

- [x] 3.1 Chequeo `player-controls` del smoke
- [x] 3.2 Specs vigentes y CHECKLIST
- [x] 3.3 Linux: 83 archivos y 843 tests; lint 0 errores y 17 advertencias; cobertura de líneas 80,76 % (antes 78,64), ramas 83,52 % (80,91), funciones 77,03 % (70,29)
- [x] 3.4 Revisión por un agente que no implementó. Primera pasada: sin bloqueantes; corregidos sus puntos 1 a 4 y 6, y el mouse quieto. Los puntos 5, 7 y 8 quedan en "Límites conocidos". Segunda pasada: sin bloqueantes ni defectos nuevos; corregidas sus observaciones de documentos
- [x] 3.5 Commits `ac4215a` (política) y `b290be5` (producto). Sobre `b290be5`: `ci-local.sh` VERDE y `ci-windows.sh` VERDE, con 843 tests en cada uno, los siete chequeos del smoke en `win-unpacked` (incluido `player-controls`) e instalador con SHA-256 `28F3D40D76FF379B917EA825789AA1E2046B0FB1D8A9486DC3230B60D88A278B`
- [ ] 3.6 Prueba de la persona en Windows (hasta entonces, PARCIAL). 2026-11-30: informa contenido que no se ve o se congela antes de 2 segundos

## 4. Diagnóstico de la congelación

- [x] 4.1 Registro de reproducción redactado, `terminal=no` y sin direcciones en consola
  - Revisión independiente, dos pasadas. La primera encontró filtraciones reales del primer diseño (servidores `.cc`, IPv6, contraseñas con espacios, nombres de contenido, rutas de Windows): se rediseñó a lista cerrada. La segunda no encontró una filtración alcanzable de la cuenta ni del servidor; sí de fragmentos de etiquetas, corregida junto con sus puntos menores. Esas últimas correcciones no tuvieron una tercera pasada
- [x] 4.2 Commit `640fc42`. Sobre él: `ci-local.sh` VERDE y `ci-windows.sh` VERDE, con 922 tests en cada uno, smoke en `win-unpacked` (incluido `playback-log`: mpv citó la cuenta en sus mensajes y el archivo conservó `curl error: HTTP error 403` sin ella) e instalador con SHA-256 `BA78051E71DB91F07AB7BEE6026D3918BFA412CEF06ADBE4A40E2811CCFF13EB`
- [x] 4.3 Leer el registro de una reproducción que falle: el corte en vivo no llega a la app (ver la ampliación del 2026-12-01). La corrección es la sección 5

## 5. Ampliación del 2026-12-01

- [x] 5.1 Tests de motor, IPC, recuperación, cambio de canal, idioma e Info. **Desvío:** se escribieron junto con el código, no antes, así que no hay corrida que demuestre que fallaban
- [x] 5.2 Addon: último `end-file` tras abrir, borrado en `play` y `stop`. Además ignora los `end-file` de stop y redirect mientras abre: antes, cambiar de canal sin `stop` podía marcar fallida la apertura nueva
- [x] 5.3 Motor e IPC: `ended`, `stalled`, `player:getStats`, idiomas en `player:play`
- [x] 5.4 Interfaz: reconexión en vivo, mensajes en español, Reintentar y Volver, fin de película o episodio
- [x] 5.5 Canal anterior y siguiente, ↑ y ↓, panel de canales con selector de categoría y superficie `panel`
- [x] 5.6 Idioma recordado
- [x] 5.7 Info
- [x] 5.8 Smoke: el chequeo comprueba que un archivo que termina se informa como `eof` (falta correrlo en Windows)
- [x] 5.9 Gates y cobertura sin bajar (959 tests; 82,56 / 84,44 / 78,93 frente a 81,38 / 84,04 / 77,9). Revisión independiente sin bloqueantes; corregidos sus menores 1–4 y 6, el 5 no aplica (`stop_pump` hace `join` antes de `clear_end`). Commit `2416b0c`. Sobre él: `ci-local.sh` VERDE y `ci-windows.sh` VERDE, smoke `player-controls` con `endReported: true` contra la libmpv real, instalador con SHA-256 `8BD99FC5479B40137C7B073EF06639D8BA2AAEAAAB0BF54B20C5B8BEB2EFD987`
- [x] 5.10 Prueba de la persona (2026-12-08, instalador `2416b0c`): "Mayormente todo lo que me pediste, todo funcionó"; la reconexión retomó tras cortar la red y el cambio de canal anduvo. Tres canales se cortaron y volvieron (proveedor, ver proposal): la persona no lo acepta como terminado

## 6. Ampliación del 2026-12-08

- [x] 6.1 Tests que fallan (los dos archivos iniciales fallaron por faltar los módulos; los de las correcciones se escribieron junto con ellas)
- [x] 6.2 Formato TS/HLS con respaldo en main, límite de apertura en el addon, `file-format` en Info
- [x] 6.3 Ajuste, memoria por canal y primer reintento inmediato
- [x] 6.4 Smoke `live-format`. La primera corrida en Windows falló (`no result after 30000 ms`): `network-timeout` de mpv no corta un servidor mudo. Con el límite en el addon pasó (`elapsedMs: 10007`)
- Revisión independiente, dos pasadas. La primera: 1 incumplimiento (un corte podía cambiar de formato) y 5 menores; la segunda: 1 bloqueante (salir con el cambio de formato pendiente reabría el canal) y 2 menores. Corregidos; la corrección de la segunda pasada no tuvo una tercera
- Linux: typecheck, lint (0 errores, 17 advertencias previas), 990 tests; cobertura 82,93 / 84,85 / 79,48 (base `2416b0c`: 82,56 / 84,44 / 78,93)
- [x] 6.5 Commit `2b0ed25`. Sobre él: `ci-local.sh` VERDE y `ci-windows.sh` VERDE, 990 tests, smoke `live-format` con `format: hls, elapsedMs: 10006`, instalador con SHA-256 `DC214D8C7AE59B539B62F2193F6B6F964C9F8D33A7B22294BCA64CF1026F5276`
- [x] 6.6 Prueba de la persona con los canales que se cortaron
  - Primera pasada (2026-12-09, 00:34 a 00:39): 10 canales en vivo abrieron en MPEG-TS sin respaldo y sin paradas por búfer, unos 2 min de reproducción en total (23 s como máximo por canal). No alcanza para juzgar los cortes; falta dejar un canal 15 a 30 min
  - En la misma pasada, un episodio terminó con error al abrir (404 del proveedor) y abrió al segundo intento
  - Segunda pasada (2026-12-11, 20:47 a 23:19 UTC, instalador de `2e8af14`): 7 canales en vivo, todos en MPEG-TS, unas 2 h 31 min en total; uno 30 min seguidos y otro 1 h 53 min seguidos. Ningún corte ni reconexión; 3 paradas por búfer de alrededor de 1 s (2 en los primeros 15 s de un canal, 1 en la hora larga). Con HLS, en la prueba anterior: 23 paradas en 899 muestras. La última apertura (23:19:13) quedó como "fallida o abortada" y el registro termina ahí; coincide con cerrar la app

## 7. Ampliación del 2026-12-09

- [x] 7.1 Tests que fallan (los de las correcciones de la revisión se escribieron junto con ellas)
- [x] 7.2 Reintento en cortes y aperturas fallidas, `eof` temprano, posición guardada
- Revisión independiente, una pasada: 1 alto (un "Resume" elegido durante la reapertura se perdía y pisaba la posición), 1 medio (se podía reabrir el episodio anterior al pasar al siguiente) y 2 menores (la tarjeta de siguiente episodio tapaba un corte; la reapertura podía quedar en pausa). Corregidos, sin segunda pasada
- Linux: typecheck, lint (0 errores, 17 advertencias previas), 1001 tests; cobertura 83,18 / 85,36 / 79,48 (base: 82,93 / 84,85 / 79,48)
- [x] 7.3 Commit `892d103`. Sobre él: `ci-local.sh` VERDE y `ci-windows.sh` VERDE, 1001 tests, smoke correcto, instalador `C:\Users\felip\lux-ci\artifacts\892d103815ce\Lux IPTV Setup 0.1.0.exe` con SHA-256 `8A081C85D20CB24B83A059B173295BE5A776FBCFF05A484464E93F8F8FB153B2`
- [x] 7.5 Segunda revisión independiente de `2b0ed25` y `892d103`: ningún defecto alto; 2 medios (una lectura antes del salto tras reabrir podía guardar ~0 s; la pregunta de continuar dejaba guardar desde 0 y en series buscaba la posición con el id de la serie) y 1 bajo (dos tandas de intentos a la vez con doble clic). Corregidos. Queda sin cambiar el bajo nativo: la espera de apertura del addon no está atada a su carga; hoy no tiene un camino dañino porque cada cambio pasa por `stop`
- [x] 7.6 Reserva de lectura (aprobada el 2026-12-09, "Si, así"): películas y series hasta 120 s o 300 MiB, en vivo 20 s o 150 MiB, en una tabla por plataforma
- Commit `2e8af14`: 1003 tests, cobertura 83,21 / 85,35 / 79,48; `ci-local.sh` y `ci-windows.sh` VERDE; instalador `C:\Users\felip\lux-ci\artifacts\2e8af14a8cae\Lux IPTV Setup 0.1.0.exe`, SHA-256 `9D0B0BB673F087B3198317E4D1A72180E5AAA6D04DB18F47C64210FA3F4D2B08`
- [ ] 7.4 Prueba de la persona. En pausa desde el 2026-12-11: la persona pide arreglar antes la navegación (paquete `catalog-navigation`)
  - 2026-12-11: un episodio retomó en 66 s y se reprodujo sin paradas; la reserva llegó a 120 s, lo que confirma el instalador nuevo. Falta: una película o serie que falle al abrir, cortar internet a mitad y la pregunta de continuar en una película
  - 2026-12-12: la persona nota que cambiar el audio en un canal en vivo tarda varios segundos. `playback.log` 03:54:14: cambio a la pista 1 con el video en 5,08 s; el audio nuevo empieza en 15,94 s, después de unos 10,6 s sin sonido, igual a la reserva de ese momento (`demuxer-cache-duration` 10,5 s). Causa probable: mpv descarta los paquetes de las pistas no elegidas, y un directo no se puede rebobinar, así que el audio nuevo llega recién en el punto de lectura. Pendiente decidir el arreglo (p. ej. reabrir el canal con la pista elegida si el audio no arranca en 1 s) con spec en C04
  - 2026-12-12: la persona dice que los subtítulos que trae el canal no se ven aunque los elija (no habla de cargar `.srt`). `playback.log` 03:49:24 y 03:54:29: mpv activa la pista 3 con el decodificador de texto (libass) y recibe datos sin parar, con unos 10 500 avisos "Subtitle with unknown duration", pero en pantalla no aparece nada. El log anonimizado no muestra el tipo de subtítulo. Hipótesis: subtítulos ocultos (closed captions EIA-608) o teletexto, que llegan en trozos sin duración y se pisan entre sí. Falta: registrar en el log el códec de la pista elegida y si hay texto (solo el largo, no el contenido), reproducirlo con una muestra y luego arreglarlo, con spec en C04
  - 2026-12-12: canal 2701 cortado sin recuperación automática. `playback.log`: desde 03:59:57 la reserva baja de 2,5 s a 0 con la descarga casi detenida; 04:00:01 el proveedor cierra la conexión (`end-file reason=0`). Reintentos automáticos a los 0, 4 y 8 s (04:00:01, :06, :15), cada uno probando `.ts` y `.m3u8`: los seis respondieron HTTP 404. La persona pulsó reconectar a las 04:00:24: 404 a los 0 y 4 s, y el tercer intento (04:00:38) abrió bien. El proveedor tuvo el canal caído unos 37 s; los reintentos automáticos cubren solo unos 16 s. Propuesta para C04: en canales en vivo, seguir reintentando con espera creciente hasta unos 60–90 s, mostrando "Reconectando…", antes de pedir el botón
