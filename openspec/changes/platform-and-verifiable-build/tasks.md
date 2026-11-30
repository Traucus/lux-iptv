# Tasks: C03 Platform and Verifiable Build

## 0. Antes de implementar

- [x] 0.1 Prueba previa de `better-sqlite3` y del arranque de Electron (`prueba-previa.md`)
- [x] 0.2 Decisiones del instalador y de `libmpv` confirmadas
- [ ] 0.3 Política con rutas exactas

## 1. Plataforma y build

- [ ] 1.1 Tests que fallen: manifiesto, build portable, descarga de `libmpv`, smoke, HTML sin mock, instalador
- [ ] 1.2 Dependencias: Electron 45.5.0, electron-builder 26.18.0, node-gyp 13.1.0, `@types/node` 24
- [ ] 1.3 `.nvmrc`, `engines`, `scripts/build-main.mjs` y scripts de `package.json`
- [ ] 1.4 `fetch-libmpv`, `NAPI_VERSION`, `rebuild-libmpv` sin `npx`
- [ ] 1.5 `--smoke-test` y `selfTest` nativo
- [ ] 1.6 Instalador NSIS
- [ ] 1.7 Sin mock en `index.html`; fixtures E2E y `baseURL`
- [ ] 1.8 README y specs vigentes

## 2. Verificación

- [ ] 2.1 Linux: tipos, lint, tests, cobertura y build
- [ ] 2.2 CI local de Windows (commit de proceso) en verde
- [ ] 2.3 Revisión por un agente que no implementó
- [ ] 2.4 Commit y CI local de Linux sobre ese commit
- [ ] 2.5 Instalación probada por la persona (pendiente hasta que la haga)
