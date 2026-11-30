# Delta: product-scope

## ADDED Requirements

### Requirement: No Licensing Backend In The Desktop Repository

The repository MUST NOT contain a licensing server, its database tooling, or dependencies used only by it.

#### Scenario: No references remain

- GIVEN the repository after this change
- WHEN source, tests, configuration, package manifest, environment template and README are searched
- THEN no reference to `licensing-api`, the license types, or the removed packages and scripts remains
- AND the active scope policy, documents under `docs/` and `openspec/`, untracked agent files, and indirect or optional dependency entries in the lockfile are not counted
- AND the mentions in `AGENTS.md` and the harness agreement are removed by a later process commit

#### Scenario: Gates do not depend on the removed code

- GIVEN a clean copy of the commit
- WHEN dependencies are installed and typecheck, lint and tests with coverage run
- THEN all of them pass

### Requirement: Shared Code Stays Type-Checked

Every TypeScript source under `src/` MUST be covered by at least one configuration run by `npm run typecheck`.

#### Scenario: Removing the API configuration

- GIVEN `tsconfig.api.json` is removed
- WHEN the files listed by the remaining configurations are compared with the tracked sources
- THEN no source is left out
