// Compares requirements with test titles in both directions.
import type { Requirement } from './requirements.ts';
import type { TestCase } from './tests.ts';

export interface TraceReport {
  ok: boolean;
  lines: string[];
}

export function checkTrace(requirements: Requirement[], tests: TestCase[]): TraceReport {
  const known = new Set(requirements.map((r) => r.id));
  const counts = new Map<string, number>();
  const failures: string[] = [];

  for (const t of tests) {
    if (t.ids.length === 0)
      failures.push(`FAIL ${t.file}:${t.line} "${t.title}" names no requirement`);
    for (const id of t.ids) {
      if (known.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
      else failures.push(`FAIL ${t.file}:${t.line} "${t.title}" names unknown ${id}`);
    }
  }

  const lines: string[] = [];
  for (const r of requirements) {
    const n = counts.get(r.id) ?? 0;
    if (r.verification !== 'test') lines.push(`${r.id}  ${r.verification.padEnd(7)}  ${r.title}`);
    else if (n === 0) failures.push(`FAIL ${r.id} has no test`);
    else lines.push(`${r.id}  ${`${n} test${n === 1 ? '' : 's'}`.padEnd(7)}  ${r.title}`);
  }

  const ok = failures.length === 0;
  lines.push(...failures);
  lines.push(
    ok
      ? `OK: ${requirements.length} requirements, ${tests.length} tests, every test linked`
      : `FAILED: ${failures.length} problem${failures.length === 1 ? '' : 's'}`,
  );
  return { ok, lines };
}
