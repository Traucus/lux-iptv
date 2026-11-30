/** Smoke test runner: every check runs, each with its own time limit. */

export type SmokeDetails = Record<string, string | number | boolean>;

export type SmokeCheck = {
  name: string;
  run: () => Promise<SmokeDetails | void>;
};

export type SmokeCheckResult =
  | { name: string; ok: true; details: SmokeDetails }
  | { name: string; ok: false; error: string };

export type SmokeReport = {
  ok: boolean;
  checks: SmokeCheckResult[];
};

const REPORT_FLAG = '--smoke-report=';

export function parseSmokeArgs(argv: readonly string[]): { enabled: boolean; reportPath: string | null } {
  const report = argv.find((arg) => arg.startsWith(REPORT_FLAG));
  return {
    enabled: argv.includes('--smoke-test'),
    reportPath: report ? report.slice(REPORT_FLAG.length) : null,
  };
}

async function runOne(check: SmokeCheck, timeoutMs: number): Promise<SmokeCheckResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`no result after ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    const details = await Promise.race([check.run(), limit]);
    return { name: check.name, ok: true, details: details ?? {} };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { name: check.name, ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

export async function runSmokeChecks(checks: SmokeCheck[], timeoutMs: number): Promise<SmokeReport> {
  const results: SmokeCheckResult[] = [];
  // One at a time: later checks depend on files the earlier ones write.
  for (const check of checks) {
    results.push(await runOne(check, timeoutMs));
  }
  return { ok: results.length > 0 && results.every((result) => result.ok), checks: results };
}
