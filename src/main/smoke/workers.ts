import { Worker } from 'node:worker_threads';

/** `true` accepts the message, `false` waits for the next one, an Error fails. */
type Verdict = boolean | Error;

/** Starts a worker, waits for the message the check needs and stops the worker. */
export function awaitWorkerMessage(
  workerPath: string,
  workerData: unknown,
  verdict: (message: unknown) => Verdict,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerPath, { workerData });
    let settled = false;
    const settle = (error?: Error): void => {
      if (settled) return;
      settled = true;
      void worker.terminate();
      if (error) reject(error);
      else resolve();
    };
    worker.on('message', (message: unknown) => {
      const result = verdict(message);
      if (result instanceof Error) settle(result);
      else if (result) settle();
    });
    worker.on('error', (error) => settle(error instanceof Error ? error : new Error(String(error))));
    worker.on('exit', (code) => settle(new Error(`the worker exited with code ${code} without answering`)));
  });
}

export function databaseWorkerVerdict(message: unknown): Verdict {
  const reply = message as { ok?: boolean; error?: string } | null;
  if (reply?.ok === true) return true;
  return new Error(reply?.error ?? 'the database worker failed');
}

/** The real ingest worker announces itself once its whole import graph has loaded. */
export function ingestWorkerVerdict(message: unknown): Verdict {
  return (message as { message?: string } | null)?.message === 'Worker thread started';
}
