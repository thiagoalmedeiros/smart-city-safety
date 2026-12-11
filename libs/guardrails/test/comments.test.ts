import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkComments,
  findCssComments,
  findHashComments,
  findHtmlComments,
  findTsComments,
} from '../src/index.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dirPath = mkdtempSync(join(tmpdir(), 'guardrails-comments-'));
  tempDirs.push(dirPath);
  return dirPath;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dirPath = tempDirs.pop();
    if (dirPath !== undefined) {
      rmSync(dirPath, { recursive: true, force: true });
    }
  }
});

describe('findTsComments', () => {
  it('detects single-line and multi-line TypeScript comments with line numbers', () => {
    const source = [
      'const firstValue = 1;',
      '// line comment',
      'const secondValue = 2;',
      '/* block',
      '   comment */',
      'const thirdValue = 3;',
    ].join('\n');

    expect(findTsComments('src/sample.ts', source)).toEqual([
      'src/sample.ts:2: comment is not allowed',
      'src/sample.ts:4: comment is not allowed',
    ]);
  });

  it('ignores comment-like sequences inside strings, templates, and regexes', () => {
    const source = [
      'const single = "// not a comment /* nope */";',
      'const division = 10 / 2 / 5;',
      'const regexAfterReturn = () => {',
      '  return /\\/\\*not-comment\\*\\//gi;',
      '};',
      'let divisor = 4;',
      'divisor /= 2;',
      'const regexAfterAssign = /=not-comment/i;',
      'const nested = `outer ${`inner ${/a\\/b/.source}`}`;',
      'const afterNested = 8 / 2;',
    ].join('\n');

    expect(findTsComments('src/clean.ts', source)).toEqual([]);
  });

  it('allows #!/usr/bin/env node on line 1 only for configured CLI entry files', () => {
    const cliSource = '#!/usr/bin/env node\nconsole.log("ok");\n';
    expect(
      findTsComments('src/cli.ts', cliSource, { allowedShebangFiles: ['src/cli.ts'] }),
    ).toEqual([]);
    expect(findTsComments('src/cli.ts', cliSource)).toEqual(['src/cli.ts:1: disallowed shebang']);
    expect(
      findTsComments('src/other.ts', cliSource, { allowedShebangFiles: ['src/cli.ts'] }),
    ).toEqual(['src/other.ts:1: disallowed shebang']);
    expect(
      findTsComments('src/cli.ts', '#!/bin/bash\n', { allowedShebangFiles: ['src/cli.ts'] }),
    ).toEqual(['src/cli.ts:1: disallowed shebang']);
  });
});

describe('findCssComments', () => {
  it('detects CSS block comments while preserving line numbers', () => {
    const css = [
      '.card {',
      '  /* comment one */',
      '  color: red;',
      '}',
      '/*',
      '  multi-line',
      '*/',
      '.badge { color: blue; }',
      '/* trailing comment',
    ].join('\n');

    expect(findCssComments('src/styles.css', css)).toEqual([
      'src/styles.css:2: CSS comment is not allowed',
      'src/styles.css:5: CSS comment is not allowed',
      'src/styles.css:9: CSS comment is not allowed',
    ]);
  });

  it('ignores comment tokens inside CSS strings and unquoted url(...) calls', () => {
    const css = [
      '.quoted { content: "/* keep \\" /* */"; }',
      ".multiline-str { content: 'line1\\n/* keep */'; }",
      '.unquoted-url { background: url(\n  http://example.com/path/*not-comment*/\\)end\n); }',
      '.quoted-url { background: url("data:text/plain,/*not-comment*/"); }',
      '.custom-fn { width: my-url(/* flag me */); }',
    ].join('\n');

    expect(findCssComments('src/styles.css', css)).toEqual([
      'src/styles.css:7: CSS comment is not allowed',
    ]);
  });
});

describe('findHtmlComments', () => {
  it('detects HTML comments while ignoring attribute values', () => {
    const html = [
      '<div data-note="<!-- not a comment -->"',
      "     title='<!-- also ignored -->'>",
      '  <!-- real comment -->',
      '  <span>text</span>',
      '  <!-- multi',
      '       line -->',
      '</div>',
      '<!-- unclosed',
    ].join('\n');

    expect(findHtmlComments('src/index.html', html)).toEqual([
      'src/index.html:3: HTML comment is not allowed',
      'src/index.html:5: HTML comment is not allowed',
      'src/index.html:8: HTML comment is not allowed',
    ]);
  });
});

describe('findHashComments', () => {
  it('detects hash comment lines and ignores inline hash characters in values', () => {
    const yaml = [
      "version: '3'",
      '# forbidden comment',
      '  # indented comment',
      'vars:',
      '  COLOR: "#ffffff"',
    ].join('\n');

    expect(findHashComments('Taskfile.yml', yaml)).toEqual([
      'Taskfile.yml:2: hash comment line is not allowed',
      'Taskfile.yml:3: hash comment line is not allowed',
    ]);
  });
});

describe('checkComments', () => {
  it('scans configured extensions and hash files while skipping ignored directories', () => {
    const rootDir = makeTempDir();
    mkdirSync(join(rootDir, 'src'), { recursive: true });
    mkdirSync(join(rootDir, 'node_modules', 'pkg'), { recursive: true });

    writeFileSync(join(rootDir, 'src', 'cli.ts'), '#!/usr/bin/env node\nexport const ok = 1;\n');
    writeFileSync(join(rootDir, 'src', 'bad.ts'), '// oops\nexport const bad = 2;\n');
    writeFileSync(join(rootDir, 'src', 'app.css'), '/* css oops */\n');
    writeFileSync(join(rootDir, 'src', 'app.html'), '<!-- html oops -->\n');
    writeFileSync(join(rootDir, 'Taskfile.yml'), '# taskfile oops\n');
    writeFileSync(join(rootDir, 'node_modules', 'pkg', 'index.ts'), '// ignored\n');

    const violations = checkComments({
      rootDir,
      extensions: ['.ts', '.css', '.html'],
      hashFiles: ['Taskfile.yml', 'missing.yml'],
      allowedShebangFiles: ['src/cli.ts'],
    });

    expect(violations).toEqual([
      'src/app.css:1: CSS comment is not allowed',
      'src/app.html:1: HTML comment is not allowed',
      'src/bad.ts:1: comment is not allowed',
      'Taskfile.yml:1: hash comment line is not allowed',
    ]);
  });
});
