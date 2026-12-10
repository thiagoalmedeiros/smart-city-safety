// Reads requirement headings ("### REQ-XXX-000 Title") and their "Verification:" lines.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Verification = 'test' | 'command' | 'review';

export interface Requirement {
  id: string;
  title: string;
  verification: Verification;
  file: string;
}

const HEADING = /^###\s+(REQ-[A-Z]+-\d{3})\s+(.+)$/;
const VERIFICATION = /^Verification:\s*(test|command|review)\s*$/;

export function readRequirements(dir: string): Requirement[] {
  const result: Requirement[] = [];
  const seen = new Map<string, string>();
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort();
  for (const file of files) {
    const lines = readFileSync(join(dir, file), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const heading = HEADING.exec(line);
      if (heading === null) return;
      const id = heading[1]!;
      const title = heading[2]!;
      if (seen.has(id)) throw new Error(`${id} is defined twice (${seen.get(id)} and ${file})`);
      seen.set(id, file);
      const method = VERIFICATION.exec(lines[i + 1] ?? '');
      if (method === null) throw new Error(`${id} has no Verification line (${file})`);
      result.push({ id, title: title.trim(), verification: method[1] as Verification, file });
    });
  }
  return result;
}
