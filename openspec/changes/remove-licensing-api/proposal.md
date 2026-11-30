# Proposal: C01 Remove Licensing API

**Estado:** APROBADA por fase el 2026-11-30. El usuario respondió "Autorizo la fase 1"; la spec sigue el plan (`docs/planning/PLAN-REMEDIACION.md`, C01) y no agrega nada fuera de él.

## Intent

Sacar del repo el servidor de licencias. No forma parte de Lux Desktop; las licencias se rehacen en F14.

## Scope

### In Scope

Borrar:

- `src/licensing-api/`
- `src/shared/types/license.ts`
- `docker/` y `docker-compose.yml` (solo levantaban el PostgreSQL del servidor)
- `tsconfig.api.json`

Quitar referencias:

- Alias `@licensing-api` en `tsconfig.json` y `vitest.config.ts`.
- Override de ESLint para `src/licensing-api/**`.
- En `package.json`: la descripción "with licensing"; los scripts `dev:api`, `build:api`, `db:up`, `db:down` y `api:license:*`; la parte de la API en `dev`, `build` y `typecheck`.
- Variables de licencias, base de datos y `LOG_LEVEL` en `.env.example`.
- Secciones de licencias en `README.md`. En `openspec/specs/00-initial-spec.md`, que ya está marcado como reemplazado, solo se agrega una nota.

Dependencias que se desinstalan: `fastify`, `@fastify/cors`, `@fastify/helmet`, `@fastify/static`, `bcrypt`, `@types/bcrypt`, `postgres`, `commander`, `dotenv`, `pino`, `pino-pretty` y `tsx`.

El plan pedía verificar `commander`, `dotenv`, `pino`, `pino-pretty` y `tsx` antes de quitarlas: solo las usaba `src/licensing-api/` (`pino-pretty` como destino de log en `server.ts`; `tsx` en sus scripts).

### Out of Scope

- `drizzle-orm`, `drizzle-kit`, `drizzle.config.ts`, `db:migrate` y `db:studio`: son de la base de escritorio y salen en C06.
- `zod`: lo usan los esquemas de `src/shared/`.
- Menciones en `AGENTS.md` y `docs/harness/README.md`: van en un commit de proceso aparte.
- `.opencode/plugins/role-separation.js` permite `npm run build:api`. Es un archivo sin seguimiento, fuera de los commits (6A); la entrada queda sin efecto.
- `.env.local`: no se abre ni se modifica.

## Controles afectados (regla 7)

- Se quita el override de ESLint de `licensing-api`: deja de existir el código que regulaba. Las reglas de `renderer`, `shared` y `main` no cambian.
- `typecheck` deja de ejecutar `tsc -p tsconfig.api.json`. Esa configuración también revisaba `src/shared/`; se comprobó con `tsc --listFilesOnly` que las configuraciones de main, preload y renderer cubren todos los archivos de `src/` fuera de `licensing-api`.

## Risks

| Riesgo | Mitigación |
|---|---|
| `npm uninstall` mueve otras versiones del lockfile | Revisar que el diff del lockfile solo quite paquetes |
| Queda una referencia a código borrado | Búsqueda con `rg`, typecheck, lint y tests |
| La cobertura cambia al borrar código | Sin tests propios, el porcentaje debe subir; se registra la nueva base |

## Rollback

Un solo commit de producto; se revierte entero.
