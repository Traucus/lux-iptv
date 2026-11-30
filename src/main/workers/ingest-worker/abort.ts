let aborted = false;
let controller = new AbortController();

export function isIngestAborted(): boolean {
  return aborted;
}

/** Signal for in-flight provider fetches. Services must not import this module. */
export function ingestAbortSignal(): AbortSignal {
  return controller.signal;
}

export function setIngestAborted(value: boolean): void {
  aborted = value;
  if (value) {
    controller.abort();
    return;
  }
  if (controller.signal.aborted) {
    controller = new AbortController();
  }
}
