import { checkZeroComments } from './comments.ts';
import { checkPartIsolation } from './isolation.ts';
import { checkReadableNaming } from './naming.ts';
import type { GuardrailReport, Violation } from './types.ts';

export function formatViolationLine(violation: Violation): string {
  return `FAIL ${violation.rule} ${violation.file}:${violation.line} ${violation.message}`;
}

export function checkGuardrails(rootDir: string): GuardrailReport {
  const violations: Violation[] = [
    ...checkZeroComments(rootDir),
    ...checkReadableNaming(rootDir),
    ...checkPartIsolation(rootDir),
  ];

  const lines = violations.map(formatViolationLine);
  const ok = violations.length === 0;
  lines.push(
    ok
      ? 'OK: 0 guardrail violations'
      : `FAILED: ${violations.length} guardrail violation${violations.length === 1 ? '' : 's'}`,
  );

  return { ok, violations, lines };
}
