# Ingest Lifecycle Specification

Estados y presentación de un intento de ingesta. Trace: FL-01, FL-02, T-02.

La columna de límites está en `../../proposal.md`. Esta spec **no** promete que un intento cancelado o fallido deje el catálogo sin cambios.

## ADDED Requirements

### Requirement: Distinct Terminal Phases

An attempt MUST end as `DONE`, `ERROR` or `CANCELLED`. A cancelled attempt MUST NOT send `ingest:done` or `catalog:ingestion-complete`. A legacy `DONE` with `counts.aborted` MUST be treated as `CANCELLED`.

#### Scenario: Cancel is not success

- GIVEN a running attempt
- WHEN the worker reports `CANCELLED`
- THEN the phase is `CANCELLED` and no success notification is sent

### Requirement: Persist Before Announcing

The worker MUST close the database before reporting `DONE` or `CANCELLED`. Main MUST reload its snapshot before sending success notifications. The terminal phase MUST stay readable after the worker is released.

#### Scenario: DONE after reload

- GIVEN a successful attempt
- WHEN main receives `DONE`
- THEN it reloads the database before `ingest:done` and progress still reads `DONE`

### Requirement: One Attempt At A Time

Start MUST fail with `INGEST_IN_PROGRESS` while a worker is alive or still terminating. Messages from a worker that no longer owns the job MUST be ignored.

#### Scenario: Start during termination

- GIVEN a finished attempt whose worker has not terminated
- WHEN another attempt starts
- THEN it fails with `INGEST_IN_PROGRESS`

### Requirement: Abort In-Flight Fetch

Cancel during a provider download MUST abort the request and MUST NOT be reported as a connection error or a timeout. Cancel during persistence is not guaranteed to take effect before persistence finishes.

#### Scenario: Cancel while downloading

- GIVEN a pending provider request
- WHEN the user cancels
- THEN the request is aborted and the outcome is `CANCELLED`

### Requirement: Failure Is Visible And Recoverable

On `ERROR` the UI MUST show the message and offer closing. When `/ingest` started the attempt it MUST also offer retry, which resubmits the same source. Polling MUST stop on any terminal phase.

#### Scenario: Retry on the ingest page

- GIVEN a failed attempt started on `/ingest`
- WHEN the user selects retry
- THEN the same source is submitted again and the failure is not shown as success

### Requirement: Failure Text Carries No Provider Content

Failure text sent to the renderer MUST NOT contain URLs, provider response bodies, or `username`, `password` or `token` parameter values. Logs are not covered here (C05).

#### Scenario: Provider echoes the request

- GIVEN a provider error body that repeats the request with its credentials
- WHEN the attempt fails
- THEN the renderer receives only the HTTP status code

### Requirement: One Dialog, Owned By Whoever Presents The Attempt

At most one ingestion dialog MUST be on screen. `/ingest` presents only attempts it started. The app-level overlay MUST be hidden only while the page shows its own dialog; otherwise it MUST present the current attempt on any route, offer cancel only while running with a known `jobId`, and offer close on `ERROR` or `CANCELLED`.

#### Scenario: No duplicate for the page attempt

- GIVEN an attempt started on `/ingest`
- WHEN progress arrives
- THEN only the page dialog is rendered

#### Scenario: Running attempt follows the user

- GIVEN a running attempt started on `/ingest`
- WHEN the user navigates to another route
- THEN the app-level overlay shows the attempt

#### Scenario: Outside attempt stays reachable on the ingest page

- GIVEN a refresh started from a list screen
- WHEN the user opens `/ingest`
- THEN the app-level overlay shows its progress or its error, with cancel or close

#### Scenario: Outside attempt does not touch the page

- GIVEN the page shows a rejected attempt (`INGEST_IN_PROGRESS`)
- WHEN the other attempt reports progress or `DONE`
- THEN the page dialog is unchanged and the form is not saved

#### Scenario: Outside failure waits for the page dialog

- GIVEN the page shows its own dialog
- WHEN another attempt fails
- THEN that failure is shown after the page dialog closes

### Requirement: Handled Attempt Does Not Reappear

An outcome that the ingest page presented MUST NOT appear again in the app-level overlay.

#### Scenario: Leave after a failure

- GIVEN an attempt started on `/ingest` that failed there
- WHEN the user navigates to another route
- THEN no ingestion dialog is shown

#### Scenario: Leave after cancelling

- GIVEN an attempt started on `/ingest` and cancelled there
- WHEN the user navigates to another route
- THEN no ingestion dialog is shown

### Requirement: Success Dismissal Belongs To Its Attempt

The delayed dismissal after `DONE` MUST NOT clear progress that arrives later.

#### Scenario: Next attempt starts before the dismissal

- GIVEN an attempt that just reported `DONE`
- WHEN another attempt reports progress before the dismissal runs
- THEN its progress stays on screen
