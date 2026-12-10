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
  files(join(APP, dir), '.ts').filter((filePath) => read(filePath).includes('@Component('));

function importPattern(layers: readonly string[]): RegExp {
  return new RegExp(`['"](?:\\.\\.\\/)+(?:${layers.join('|')})\\/`);
}

function hasDisallowedModelCode(source: string): boolean {
  return (
    /['"]@angular\/|@Injectable|@Component|\binject\(|HttpClient/.test(source) ||
    importPattern(['services', 'pages', 'containers', 'components']).test(source)
  );
}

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
      expect(text, rel(file)).not.toMatch(/\binject\(|HttpClient/);
      expect(text, rel(file)).toContain('ChangeDetectionStrategy.OnPush');
    }
    for (const file of files(join(APP, 'components'), '.ts')) {
      expect(read(file), rel(file)).not.toMatch(importPattern(['services', 'containers', 'pages']));
    }
  });

  it('REQ-CON-002 lets pages compose containers only, with no services', () => {
    for (const file of decorated('pages')) {
      const text = read(file);
      expect(text, rel(file)).not.toMatch(/\binject\(|HttpClient/);
      expect(text, rel(file)).not.toMatch(importPattern(['services', 'components']));
      expect(text, rel(file)).toMatch(importPattern(['containers']));
    }
    for (const file of files(join(APP, 'pages'), '.ts')) {
      expect(read(file), rel(file)).not.toMatch(importPattern(['services', 'components']));
    }
  });

  it('REQ-CON-002 forbids containers from importing pages and services from importing UI layers', () => {
    for (const file of files(join(APP, 'containers'), '.ts')) {
      expect(read(file), rel(file)).not.toMatch(importPattern(['pages']));
    }
    for (const file of files(join(APP, 'services'), '.ts')) {
      expect(read(file), rel(file)).not.toMatch(
        importPattern(['pages', 'containers', 'components']),
      );
    }
  });

  it('REQ-CON-002 keeps models free of Angular and service imports', () => {
    for (const file of files(join(APP, 'models'), '.ts')) {
      expect(hasDisallowedModelCode(read(file)), rel(file)).toBe(false);
    }
  });

  it('REQ-CON-002 detects single/double quotes and arbitrary relative depths for cross-layer checks', () => {
    expect(importPattern(['services']).test(`import { Example } from '../services/example';`)).toBe(
      true,
    );
    expect(
      importPattern(['services']).test(`import { Example } from "../../../services/example";`),
    ).toBe(true);
    expect(importPattern(['pages']).test(`import { Page } from "../../pages/page";`)).toBe(true);
    expect(hasDisallowedModelCode(`import { Injectable } from '@angular/core';`)).toBe(true);
    expect(
      hasDisallowedModelCode(`import { SimApiService } from "../services/sim-api.service";`),
    ).toBe(true);
    expect(hasDisallowedModelCode(`const service = inject(Foo);`)).toBe(true);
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
