# Delta: desktop-shell

## ADDED Requirements

### Requirement: Smoke Test Mode

When started with `--smoke-test`, the app MUST run its self checks instead of its normal startup, write a JSON report and exit. The exit code MUST be 0 only if every check passed. It MUST use a temporary data directory and MUST NOT read or write the user's data.

The checks MUST cover: the database in the main process, the same database from a worker thread, the ingest worker loading, the native addon, libmpv loaded from `LUX_LIBMPV_DIR`, mpv initialized with `vo=null` and `ao=null`, and `window.luxAPI` exposed to the packaged renderer in a sandboxed window.

#### Scenario: All checks pass

- GIVEN a packaged app with its resources
- WHEN it runs with `--smoke-test --smoke-report=<file>`
- THEN the report MUST list every check as passed
- AND the exit code MUST be 0

#### Scenario: One check fails

- GIVEN a check that throws
- WHEN the smoke test runs
- THEN the remaining checks MUST still run
- AND the report MUST name the failed check and its error
- AND the exit code MUST be 1

#### Scenario: A check hangs

- GIVEN a check that is waiting and never finishes
- WHEN its time limit passes
- THEN it MUST be reported as failed and the app MUST exit

A native call that blocks the main process cannot be interrupted from inside the app; the caller of the smoke test MUST set its own time limit.

#### Scenario: libmpv from another folder

- GIVEN libmpv is loaded from a folder other than `LUX_LIBMPV_DIR`
- WHEN the smoke test runs
- THEN the libmpv check MUST fail

### Requirement: No Bridge Mock in the Product

`src/renderer/index.html` MUST NOT define `window.luxAPI`. Browser tests MUST install their own mock.

#### Scenario: Product HTML has no mock

- GIVEN the renderer HTML
- WHEN it is read
- THEN it MUST NOT assign `window.luxAPI`
