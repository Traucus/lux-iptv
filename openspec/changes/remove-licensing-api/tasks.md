# Tasks: C01 Remove Licensing API

## 1. Código y configuración

- [x] 1.1 Borrar `src/licensing-api/`, `src/shared/types/license.ts`, `docker/`, `docker-compose.yml` y `tsconfig.api.json`
- [x] 1.2 Quitar alias y override de ESLint
- [x] 1.3 Limpiar scripts y descripción de `package.json`
- [x] 1.4 Desinstalar las dependencias aprobadas. En el lockfile salen 125 entradas, no entra ninguna ni cambia de versión; solo se mueven marcas `dev`/`devOptional`; `dotenv` queda como transitiva
- [x] 1.5 Limpiar `.env.example` y `README.md`; nota en `openspec/specs/00-initial-spec.md`

## 2. Cierre

- [x] 2.1 Búsqueda sin referencias. `typecheck` cubre los 156 archivos que listan las tres configuraciones; no queda fuente sin cubrir
- [x] 2.2 En verde: 89 archivos y 825 tests; lint 0 errores y 19 advertencias. Cobertura: sentencias y líneas 75,55 %, ramas 79,97 %, funciones 64,36 % (nueva base)
- [x] 2.3 Revisión por un agente que no implementó: sin bloqueantes; corregidos sus cuatro detalles
- [x] 2.4 Commit `fb7ad66` y CI local verde sobre ese commit
- [x] 2.5 Commit de proceso: `AGENTS.md` y `docs/harness/README.md`
