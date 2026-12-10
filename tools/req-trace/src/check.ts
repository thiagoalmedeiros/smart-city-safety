import type { Requirement } from './requirements.ts';
import type { TestCase } from './tests.ts';

export interface TraceReport {
  ok: boolean;
  lines: string[];
}

export function checkTrace(requirements: Requirement[], tests: TestCase[]): TraceReport {
  const known = new Set(requirements.map((requirement) => requirement.id));
  const counts = new Map<string, number>();
  const failures: string[] = [];

  for (const testCase of tests) {
    if (testCase.ids.length === 0)
      failures.push(
        `FAIL ${testCase.file}:${testCase.line} "${testCase.title}" names no requirement`,
      );
    for (const id of testCase.ids) {
      if (known.has(id)) counts.set(id, (counts.get(id) ?? 0) + 1);
      else
        failures.push(
          `FAIL ${testCase.file}:${testCase.line} "${testCase.title}" names unknown ${id}`,
        );
    }
  }

  const lines: string[] = [];
  for (const requirement of requirements) {
    const testCount = counts.get(requirement.id) ?? 0;
    if (requirement.verification !== 'test')
      lines.push(`${requirement.id}  ${requirement.verification.padEnd(7)}  ${requirement.title}`);
    else if (testCount === 0) failures.push(`FAIL ${requirement.id} has no test`);
    else
      lines.push(
        `${requirement.id}  ${`${testCount} test${testCount === 1 ? '' : 's'}`.padEnd(7)}  ${requirement.title}`,
      );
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
