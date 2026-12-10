import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = new URL('../src/', import.meta.url).pathname;
const GLOBAL = readFileSync(join(SRC, 'styles.css'), 'utf8');

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return path.endsWith('.css') ? [path] : [];
  });
}

const tokensUsed = (css: string) => [...css.matchAll(/var\((--scs-[a-z0-9-]+)/g)].map((m) => m[1]!);
const tokensDefined = new Set([...GLOBAL.matchAll(/(--scs-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!));

describe('visual identity', () => {
  it('REQ-CON-007 defines the design tokens once in the global stylesheet', () => {
    for (const token of [
      '--scs-accent',
      '--scs-signal',
      '--scs-canvas',
      '--scs-surface',
      '--scs-ink',
      '--scs-radius-md',
      '--scs-shadow-sm',
    ]) {
      expect(tokensDefined.has(token), token).toBe(true);
    }
    for (const mode of ['vehicle', 'bike', 'pedestrian', 'tram'])
      expect(tokensDefined.has(`--scs-mode-${mode}`)).toBe(true);
    for (const layer of ['road', 'sidewalk', 'bike', 'crosswalk', 'rail'])
      expect(tokensDefined.has(`--scs-layer-${layer}`)).toBe(true);
  });

  it('REQ-CON-007 uses only defined tokens and no colour literals in component stylesheets', () => {
    for (const file of cssFiles(join(SRC, 'app'))) {
      const css = readFileSync(file, 'utf8');
      const name = relative(SRC, file);
      expect(css, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/);
      for (const token of tokensUsed(css))
        expect(tokensDefined.has(token), `${name} uses ${token}`).toBe(true);
    }
  });

  it('REQ-CON-007 has the 900 px and 560 px breakpoints and honours reduced motion', () => {
    expect(GLOBAL).toMatch(/@media \(max-width: 900px\)/);
    expect(GLOBAL).toMatch(/@media \(max-width: 560px\)/);
    expect(GLOBAL).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
  });
});
