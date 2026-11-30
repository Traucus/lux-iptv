# C03 — Prueba previa

Fecha: 2026-11-30. Se hizo en carpetas aisladas, fuera del repo.

## 1. ¿El mismo binario de `better-sqlite3` sirve en Node y en Electron?

**Sí.** `better-sqlite3` 13.2.0 usa Node-API (`NAPI_VERSION=10` en su `binding.gyp`), no tiene script de instalación y trae binarios en `prebuilds/` para `linux-x64` y `win32-x64`. No se compiló nada.

La prueba abre una base en WAL desde el hilo principal y desde un worker, que inserta 20.000 filas en 20 transacciones mientras el hilo principal también escribe. Pasa si el worker termina bien y no falta ninguna fila de ninguno de los dos.

| Entorno | Node | ABI | Resultado |
|---|---|---|---|
| Linux, Node | 24.22.1 | 137 | OK |
| Linux, Electron 45.5.0 como Node | 24.22.3 | 150 | OK |
| Linux, proceso principal de Electron 45.5.0 (`--no-sandbox`, headless) | 24.22.3 | 150 | OK |
| Windows x64, Node | 24.20.0 | 137 | OK |
| Windows x64, Electron 45.5.0 como Node | 24.22.3 | 150 | OK |
| Windows x64, proceso principal de Electron 45.5.0 | 24.22.3 | 150 | OK |

En Windows la base se creó en una ruta con espacios, `ñ` y tildes. SQLite 3.54.1 en todos los casos. El plan B no hace falta.

Límite: no se probó todavía dentro de Vitest ni dentro de la app empaquetada. Eso lo cubren los tests de C06 y el `--smoke-test` de C03.

## 2. Electron 45 ya no descarga su binario al instalarse

El paquete `electron` 45 no tiene `postinstall`: descarga el binario en el primer uso o con `install-electron`, y lo comprueba contra `checksums.json`. El build y el CI deben pedir la descarga de forma explícita.

## 3. Hallazgo: en el PC de pruebas, Electron no arranca bajo `AppData\Local\Programs`

Electron 45.5.0 y 44.11.6 se cierran al arrancar (código `0x80000003`) si la carpeta tiene permisos heredados de aplicaciones aisladas de Windows (AppContainer) y le falta el de `ALL APPLICATION PACKAGES`:

```
FATAL:electron\shell\browser\win\install_dir_access.cc:52] Sandboxed processes cannot read <carpeta>:
its ACL has an entry for an AppContainer package SID but none for ALL APPLICATION PACKAGES, so Windows
denies the sandbox token access. Grant it with: icacls "<carpeta>" /grant *S-1-15-2-1:(OI)(CI)(RX)
```

Comprobado en este PC:

| Carpeta | Electron 44.11.6 | Electron 45.5.0 |
|---|---|---|
| Bajo el perfil del usuario | Arranca | Arranca |
| Bajo `AppData\Local\Temp` | No probado | No arranca |
| Bajo `AppData\Local\Programs` | No arranca | No arranca |
| `Programs`, tras dar el permiso a la carpeta de la app | No probado | Arranca: ventana aislada y prueba de base completa |

`AppData\Local\Programs` de este PC tiene 28 entradas de paquetes AppContainer y ninguna para `ALL APPLICATION PACKAGES`. Es donde instala NSIS por usuario.

- El respaldo del plan (Electron 44) **no lo evita**.
- No se probó si Electron 33, la versión actual, tiene el mismo problema, ni cómo se comporta un PC sin esas entradas.

**Decisión de C03, a confirmar por la persona al cerrar el paquete:** el instalador da lectura y ejecución a `ALL APPLICATION PACKAGES` (`S-1-15-2-1`) **solo sobre la carpeta de instalación de la app**. Es el permiso que `Program Files` trae por defecto: permite a las aplicaciones aisladas de Windows leer los binarios de Lux, no escribirlos ni leer los datos del usuario. La alternativa es instalar para todos los usuarios en `Program Files`, que exige permisos de administrador.

## Carpetas de prueba en Windows

Quedan en el PC y se pueden borrar a mano: `%TEMP%\lux-spike-c03`, `%USERPROFILE%\lux-spike-c03`, `%USERPROFILE%\lux-spike-e44`, `%LOCALAPPDATA%\Programs\lux-spike-c03` y `%LOCALAPPDATA%\Programs\lux-spike-e44`. En `%LOCALAPPDATA%\Programs\lux-spike-c03` se agregó el permiso de la sección 3.
