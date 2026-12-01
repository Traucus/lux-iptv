# Tasks: C03 Platform and Verifiable Build

## 0. Antes de implementar

- [x] 0.1 Prueba previa de `better-sqlite3` y del arranque de Electron (`prueba-previa.md`)
- [x] 0.2 Decisiones del instalador y de `libmpv` confirmadas
- [x] 0.3 Política con rutas exactas

## 1. Plataforma y build

- [x] 1.1 Tests que fallaban antes: manifiesto, build portable, descarga de `libmpv`, smoke, HTML sin mock, instalador
- [x] 1.2 Dependencias: Electron 45.5.0, electron-builder 26.18.0, node-gyp 13.1.0, `@types/node` 24. En producción no se agrega ni cambia ningún paquete; sale el árbol de `electron`
- [x] 1.3 `.nvmrc`, `engines`, `scripts/build-main.mjs` y scripts de `package.json`
- [x] 1.4 `fetch-libmpv`, `NAPI_VERSION`, `rebuild-libmpv` sin `npx`
- [x] 1.5 `--smoke-test` y `selfTest` nativo
- [x] 1.6 Instalador NSIS (compila; su ejecución la prueba la persona)
- [x] 1.7 Sin mock en `index.html`; fixtures E2E y `baseURL`
- [x] 1.8 README y specs vigentes

La suite E2E no se pudo ejecutar el 2026-11-30: los 13 casos fallan al abrir el navegador porque Playwright 1.62.1 pide `chromium_headless_shell-1234` y no está descargado. No se descargó. Queda sin verificar.

## 2. Verificación

- [x] 2.1 Linux: 77 archivos y 757 tests; lint 0 errores y 17 advertencias; cobertura de líneas 78,64 % (antes 78,63), ramas 80,91 % (80,68), funciones 70,29 % (69,24). El build en copia limpia se comprueba con `ci-local.sh` sobre el commit (2.4)
- [x] 2.2 CI local de Windows en verde sobre el árbol de trabajo; se repite sobre el commit (2.4)
- [x] 2.3 Revisión por un agente que no implementó: sin bloqueantes; corregidos los menores salvo los anotados en "Límites conocidos"
- [x] 2.4 Commits `56ca560` (política y CI de Windows), `8baf4e3` (producto) y `f0ddbdb` (CI de Linux y documentos). Sobre `f0ddbdb`: `ci-local.sh` VERDE, con build en copia limpia, y `ci-windows.sh` VERDE, con instalador (SHA-256 `897148CA1C385A07E32BE35EFD8B742FD4EF09A2F8386878ADC914E18B534B01`) y los seis chequeos del smoke en `win-unpacked`
- [x] 2.5 Instalación probada por la persona el 2026-11-30: "se instaló sin problemas"; las capturas muestran la app instalada con un catálogo y reproduciendo video. No se ejecutó el smoke sobre la app instalada, no se informó si el instalador mostró advertencias y no fue una máquina limpia: esa prueba queda para C18, que ya la incluye
  - Hallazgos de la misma prueba, fuera del alcance de C03: reproductor (audio, subtítulos, formato de pantalla, iconos) → C04; catálogo (tarjetas superpuestas, desplazamiento distinto entre pantallas, falta una lista de categorías) → C14
