# Delta: windows-build

## ADDED Requirements

### Requirement: Supported Platform

The desktop app MUST use Electron 45, declared with an exact version in `devDependencies`. Development and CI MUST use Node 24 (`>=24.15.0`).

#### Scenario: Electron is not a runtime dependency

- GIVEN `package.json`
- WHEN it is read
- THEN `electron` MUST be in `devDependencies` and not in `dependencies`

### Requirement: Portable Build

`npm run build` MUST work on Linux and Windows from a clean checkout. It MUST produce the main entry, the compiled preload, the renderer and every SQL migration. It MUST NOT depend on POSIX-only commands.

#### Scenario: Build output is complete

- GIVEN a clean checkout with dependencies installed
- WHEN `npm run build` runs
- THEN `dist/main/entry.cjs`, `dist/main/index.js`, `dist/preload/index.js`, `dist/renderer/index.html` and the migrations MUST exist

#### Scenario: Stale output is removed

- GIVEN a file left in `dist/main` by an earlier build
- WHEN the build runs
- THEN that file MUST NOT remain

### Requirement: Pinned libmpv Artifact

The build MUST take libmpv only from the artifact pinned in `scripts/libmpv-artifact.json` (URL, size and SHA-256). It MUST verify a downloaded or cached copy before extracting it, keep its own copy outside the repository, and copy only `libmpv-2.dll` into `vendor/libmpv`.

#### Scenario: Hash mismatch

- GIVEN a file whose SHA-256 differs from the pinned one
- WHEN the fetch script verifies it
- THEN it MUST fail without extracting it

#### Scenario: Cached copy

- GIVEN a verified copy in the cache
- WHEN the fetch script runs again
- THEN it MUST NOT download it again

### Requirement: Installer Grants Sandbox Read Access

The Windows installer MUST grant `ALL APPLICATION PACKAGES` (`S-1-15-2-1`) read and execute access on the app installation folder. It MUST NOT grant write access, and MUST NOT apply the grant to a folder whose name is not the app's.

#### Scenario: Default per-user install

- GIVEN a per-user install under `AppData\Local\Programs`
- WHEN the installer finishes
- THEN the app MUST start with the Chromium sandbox on

#### Scenario: Unexpected folder

- GIVEN an installation folder with a different name
- WHEN the installer runs
- THEN it MUST NOT change that folder's permissions

#### Scenario: Grant fails

- GIVEN the permission command returns an error
- WHEN the installer finishes
- THEN it MUST tell the user

### Requirement: Local Windows CI

A local script MUST verify a commit in a clean copy on Windows: dependencies, typecheck, lint, tests with coverage, native addon, libmpv, NSIS installer, packaged files and the smoke test of the unpacked app. It MUST NOT install the app.

#### Scenario: A step fails

- GIVEN any step returns a non-zero code
- WHEN the script runs
- THEN it MUST stop and report the run as failed
