import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const APP = new URL('../src/app/', import.meta.url).pathname;

function files(dir: string, ext: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path, ext);
    return path.endsWith(ext) && !path.endsWith('.test.ts') ? [path] : [];
  });
}

const read = (path: string) => readFileSync(path, 'utf8');
const rel = (path: string) => relative(APP, path);
const decorated = (dir: string) =>
  files(join(APP, dir), '.ts').filter((f) => read(f).includes('@Component('));

describe('layer boundaries', () => {
  it('REQ-CON-002 has the pages, containers, components, services and models folders', () => {
    for (const dir of ['pages', 'containers', 'components', 'services', 'models']) {
      expect(statSync(join(APP, dir)).isDirectory(), dir).toBe(true);
    }
  });

  it('REQ-CON-002 names files by layer', () => {
    const suffix: Record<string, string> = {
      pages: '.page.ts',
      containers: '.container.ts',
      components: '.component.ts',
    };
    for (const [dir, end] of Object.entries(suffix)) {
      for (const file of decorated(dir)) expect(file.endsWith(end), rel(file)).toBe(true);
    }
  });

  it('REQ-CON-002 keeps components presentational and on OnPush', () => {
    for (const file of decorated('components')) {
      const text = read(file);
      expect(text, rel(file)).not.toMatch(/\binject\(|HttpClient|from '\.\.\/\.\.\/services\//);
      expect(text, rel(file)).toContain('ChangeDetectionStrategy.OnPush');
    }
    for (const file of files(join(APP, 'components'), '.ts')) {
      expect(read(file), rel(file)).not.toMatch(/from '\.\.\/\.\.\/(services|containers|pages)\//);
    }
  });

  it('REQ-CON-002 lets pages compose containers only, with no services', () => {
    for (const file of decorated('pages')) {
      const text = read(file);
      expect(text, rel(file)).not.toMatch(/\binject\(|HttpClient|\/services\/|\/components\//);
      expect(text, rel(file)).toMatch(/from '\.\.\/\.\.\/containers\//);
    }
  });

  it('REQ-CON-002 uses external templates and stylesheets everywhere', () => {
    const all = [
      ...decorated('pages'),
      ...decorated('containers'),
      ...decorated('components'),
      join(APP, 'app.ts'),
    ];
    for (const file of all) {
      const text = read(file);
      expect(text, rel(file)).not.toMatch(/\btemplate\s*:|\bstyles\s*:/);
      expect(text, rel(file)).toMatch(/templateUrl:/);
      expect(text, rel(file)).toMatch(/styleUrl:/);
    }
  });
});
