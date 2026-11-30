# Proposal: C03 Platform and Verifiable Build

**Estado:** APROBADA por fase el 2026-11-30 ("Autorizo la fase 1"). Sigue el plan (`docs/planning/PLAN-REMEDIACION.md`, C03). Las dos decisiones que agregó la prueba previa quedaron confirmadas el mismo día: permiso del instalador ("1, ok") y artefacto exacto de `libmpv` ("2, ok version exacta"). Evidencia en `prueba-previa.md`.

## Intent

Tener un build que funcione desde una copia limpia, un instalador de Windows y una forma de comprobar sin intervención que la app empaquetada arranca.

## Scope

### In Scope

Plataforma:

- Electron 45.5.0, versión exacta, en `devDependencies`.
- Node 24: `.nvmrc`, `engines` (`>=24.15.0`) y `@types/node` 24.
- `electron-builder` 26.18.0.
- `node-gyp` 13.1.0, versión exacta, en `devDependencies`; la addon deja de usar `npx`.
- `NAPI_VERSION=8` en `binding.gyp`.

Build:

- `scripts/build-main.mjs`, portable: limpia `dist/main`, `dist/preload` y `dist/shared`, compila main y preload y copia `entry.cjs` y las migraciones. `dev:main` usa el mismo script para copiar.
- `build` compila; `package:win` además genera el instalador NSIS. Se quitan los destinos que no se prueban solo si estorban; no se agregan.
- `asarUnpack` para archivos `.node` y `npmRebuild: false`.
- `scripts/fetch-libmpv.mjs` con el artefacto fijado en `scripts/libmpv-artifact.json`: descarga a una caché propia fuera del repo, verifica tamaño y SHA-256 (también de la copia guardada), extrae en una carpeta nueva y copia solo `libmpv-2.dll` a `vendor/libmpv`.
- Instalador: `installer/installer.nsh` da lectura y ejecución a `ALL APPLICATION PACKAGES` solo sobre la carpeta de instalación, y solo si esa carpeta es la de la app. Instalación por usuario, sin administrador.

Verificación:

- `--smoke-test` en la app: base en el proceso principal y en un worker, addon, `libmpv` cargada desde la carpeta empaquetada, mpv iniciado con `vo=null` y `ao=null`, y `window.luxAPI` expuesto en una ventana aislada. Escribe un informe JSON y sale con 0 o 1. Usa una carpeta de datos temporal: no toca los datos de la persona.
- Función nativa `selfTest` en la addon para el paso anterior.
- CI local de Windows (`scripts/ci-windows.sh` y `scripts/ci-windows.ps1`), como commit de proceso: copia limpia del commit en una carpeta de Windows, `npm ci`, tipos, lint, tests con cobertura, binario de Electron, `libmpv`, addon con MSVC, instalador, comprobación de archivos y smoke de la app sin instalar.

Limpieza:

- El `luxAPI` falso de `src/renderer/index.html` pasa a los fixtures de Playwright.
- `playwright.config.ts` declara `baseURL`.
- README al día con Node, Electron y los comandos de build.

### Out of Scope

- `better-sqlite3` (C06): la base sigue siendo sql.js.
- Superficie de video, HWND, DPI y OSD (C04). `selfTest` no crea ventanas ni cambia la reproducción.
- Seguridad: `webSecurity`, navegación, CSP, logs con credenciales y carga segura de la DLL (C05). El smoke solo comprueba desde qué ruta se cargó la DLL.
- Avisos de licencia de `libmpv` y atribuciones (C18).
- Firma de código del instalador.
- Poner en verde la suite E2E completa. C03 arregla `baseURL` y los mocks; el resultado de ejecutarla se registra tal como salga.

## Permiso del instalador

Electron 45 no arranca desde `AppData\Local\Programs` en el PC de pruebas (`prueba-previa.md`, sección 3). El instalador ejecuta `icacls <carpeta de la app> /grant *S-1-15-2-1:(OI)(CI)(RX) /T /Q`. No da escritura ni toca la carpeta de datos. Como el comando es recursivo, solo se ejecuta si el nombre de la carpeta de instalación es el de la app; así una ruta pasada a mano con `/D=` hacia una carpeta con otro nombre no cambia sus permisos (ver "Límites conocidos"). Si falla, el instalador avisa.

## Controles afectados

- Se agrega el CI local de Windows. Su comando es el único que se suma a la lista permitida del harness.
- `scripts/ci-local.sh` suma el build de la app y exige Node 24.
- El CI de Windows borra, solo si termina en verde, la copia que creó y la carpeta temporal de su propio smoke.
- `package.json` y `package-lock.json` entran en la política con su ruta exacta.
- Rutas agregadas a la política durante el paquete: `src/main/entry.cjs` (el smoke fija su carpeta antes de que arranque Electron) y `scripts/ci-local.sh`.
- Ningún control se apaga ni se relaja.

## Límites conocidos

- La protección del instalador compara el nombre de la carpeta. No exige la ruta literal bajo `AppData\Local\Programs` porque Windows permite redirigirla. Quien pase a mano `/D=` hacia una carpeta que ya existe y se llama como la app (`lux-iptv`) le daría ese permiso de lectura a todo su contenido.
- El smoke no ejecuta el arranque normal (base de la persona, ingesta, handlers IPC) ni reproduce video. "La ventana dibuja" significa que React puso algo en la página. La ruta del worker de ingesta está repetida en el smoke y en el orquestador.
- Una llamada nativa bloqueada solo la corta el límite externo del CI.
- `scripts/dev-electron.sh` ya no sirve con Electron 45 (usa un binario que `npm ci` no descarga y no copia las migraciones). No se encontraron referencias a él. Borrarlo no está en la lista del plan, así que queda para decidir.
- `@electron/rebuild` 3.x sigue en `devDependencies` sin que se encontrara un uso, y trae una dependencia desde git sin verificación de integridad (ya estaba antes de C03). `electron-builder` incluye su propia versión. Quitarlo queda para decidir.

## Risks

| Riesgo | Mitigación |
|---|---|
| node-gyp no encuentra Visual Studio Build Tools 2026 | Probarlo primero en el CI de Windows; si falla, detenerse e informar antes de instalar nada |
| Tests que solo pasan en Linux | El CI de Windows ejecuta la suite completa |
| Electron 45 cambia algo que la app usa | typecheck, tests y smoke; la reproducción real se valida en C04 |
| La release de `libmpv` desaparece | Copia propia en la caché del PC que compila, verificada por SHA-256 |
| El instalador no se puede probar sin instalar | La instalación la prueba la persona; el CI no instala programas |

## Verificación

1. Linux: tipos, lint, tests y cobertura sin bajar; `npm run build` desde una copia limpia.
2. Windows: CI local verde, con instalador generado y smoke de `win-unpacked` en verde.
3. Persona: instalar y abrir la app. Sin ese paso C03 queda PARCIAL en Windows.

## Rollback

Un commit de producto y los de proceso; se revierten enteros.
