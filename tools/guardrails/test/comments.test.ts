import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkZeroComments,
  findCssCommentViolations,
  findHashCommentViolations,
  findHtmlCommentViolations,
  findTsCommentViolations,
} from '../src/index.ts';

function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

describe('REQ-GRD-001 zero comments', () => {
  it('REQ-GRD-001 rejects line and block comments in TypeScript including template expressions', () => {
    const source = [
      'const first = 1; // trailing comment',
      '/* block',
      '   comment */',
      'const msg = `hello ${/* inline */ first}`;',
    ].join('\n');
    const violations = findTsCommentViolations('src/sample.ts', source, false);
    expect(violations.map((item) => item.line)).toEqual([1, 2, 4]);
    expect(violations.every((item) => item.rule === 'REQ-GRD-001')).toBe(true);
  });

  it('REQ-GRD-001 ignores comment-like tokens inside strings, templates, regexes, and division', () => {
    const source = [
      "const url = 'https://example.com/\\'/*not-a-comment*/';",
      'const quoted = "http://localhost:8080 // nope";',
      'const templated = `prefix \\` // ${100 / 2} middle ${({ nested: 1 }).nested} /* ok */`;',
      'const hexNum = 0xff_00n;',
      'const sciNum = 3.14e-2;',
      'const pattern = /https?:\\/\\/[//]*test/gi;',
      'const half = (10 + 20) / 2;',
      'function check(cond: boolean) {',
      '  if (cond) /abc/.test("abc");',
      '  return /def/;',
      '}',
    ].join('\n');
    expect(findTsCommentViolations('src/clean.ts', source, false)).toEqual([]);
    expect(
      findTsCommentViolations('src/unclosed.ts', 'const regex = /abc\nconst v = `unclosed', false),
    ).toEqual([]);
    expect(findTsCommentViolations('src/unclosed-block.ts', '/* unclosed', false)).toHaveLength(1);
    expect(findTsCommentViolations('src/unclosed-str.ts', "const val = 'abc\n", false)).toEqual([]);
  });

  it('REQ-GRD-001 allows only line-1 node shebang on CLI TypeScript files', () => {
    expect(
      findTsCommentViolations('src/cli.ts', '#!/usr/bin/env node\nexport const ok = 1;\n', true),
    ).toEqual([]);

    const badInterpreter = findTsCommentViolations(
      'src/cli.ts',
      '#!/bin/bash\nexport const ok = 1;\n',
      true,
    );
    expect(badInterpreter).toHaveLength(1);
    expect(badInterpreter[0]?.line).toBe(1);

    const nonCli = findTsCommentViolations(
      'src/helper.ts',
      '#!/usr/bin/env node\nexport const ok = 1;\n',
      false,
    );
    expect(nonCli).toHaveLength(1);
    expect(nonCli[0]?.line).toBe(1);
  });

  it('REQ-GRD-001 checks CSS comments while ignoring strings and unquoted url()', () => {
    const css = [
      '.card {',
      "  content: '/* inside \\'string\\' */\\\n';",
      '  background-image: url(\n    https://cdn.example.com/bg\\).png\n  );',
      '  background: url("https://cdn.example.com/quoted.png");',
      '  /* real css comment',
      '     line 5 */',
      '  color: red; // disallowed line comment',
      '}',
    ].join('\n');
    const violations = findCssCommentViolations('src/app.css', css);
    expect(violations.map((item) => item.line)).toEqual([8, 10]);
    expect(findCssCommentViolations('src/unclosed.css', '/* unclosed')).toHaveLength(1);
  });

  it('REQ-GRD-001 checks HTML comments while ignoring attribute string literals', () => {
    const html = [
      '<div data-hint="<!-- not a comment\nstill attr -->">',
      '  <!-- real html comment',
      '  -->',
      '  <span>Hello</span>',
      '</div>',
    ].join('\n');
    const violations = findHtmlCommentViolations('src/app.html', html);
    expect(violations.map((item) => item.line)).toEqual([3]);
    expect(findHtmlCommentViolations('src/unclosed.html', '<!-- unclosed')).toHaveLength(1);
    const emptyDir = makeTempDir('guardrails-empty-comments-');
    expect(checkZeroComments(emptyDir)).toEqual([]);
  });

  it('REQ-GRD-001 checks hash comment lines in Taskfile, compose, and Dockerfile', () => {
    const root = makeTempDir('guardrails-comments-');
    mkdirSync(join(root, 'libs', 'demo', 'src'), { recursive: true });
    mkdirSync(join(root, 'infra', 'sim'), { recursive: true });

    writeFileSync(
      join(root, 'libs', 'demo', 'package.json'),
      JSON.stringify({ name: '@scs/demo', bin: { demo: './dist/main.js', raw: './bin/raw.sh' } }),
    );
    writeFileSync(
      join(root, 'libs', 'demo', 'src', 'main.ts'),
      '#!/usr/bin/env node\nexport const ready = true;\n',
    );
    writeFileSync(join(root, 'libs', 'demo', 'src', 'style.css'), '.box { color: #fff; }\n');
    writeFileSync(join(root, 'libs', 'demo', 'src', 'view.html'), '<p>ok</p>\n');
    writeFileSync(
      join(root, 'libs', 'demo', 'Taskfile.yml'),
      "version: '3'\n# bad comment\ntasks:\n  check:\n    cmds: []\n",
    );
    writeFileSync(join(root, 'Taskfile.yml'), "version: '3'\n# root comment\n");
    writeFileSync(join(root, 'infra', 'Taskfile.yml'), "version: '3'\n# infra comment\n");
    writeFileSync(join(root, 'infra', 'docker-compose.yml'), 'services:\n  # compose comment\n');
    writeFileSync(
      join(root, 'infra', 'sim', 'Dockerfile'),
      'FROM node:22-slim\n# docker comment\n',
    );

    const violations = checkZeroComments(root);
    expect(violations.map((item) => `${item.file}:${item.line}`)).toEqual([
      'libs/demo/Taskfile.yml:2',
      'Taskfile.yml:2',
      'infra/Taskfile.yml:2',
      'infra/docker-compose.yml:2',
      'infra/sim/Dockerfile:2',
    ]);
    expect(findHashCommentViolations('Taskfile.yml', "color: '#fff'\n  # real\n")).toHaveLength(1);
  });

  it('REQ-GRD-001 checks single-part directory when no workspace subdirs exist', () => {
    const partDir = makeTempDir('guardrails-single-comments-');
    mkdirSync(join(partDir, 'src'), { recursive: true });
    writeFileSync(join(partDir, 'package.json'), '{"name":"@scs/solo"}');
    writeFileSync(join(partDir, 'src', 'index.ts'), '// comment\nexport const val = 1;\n');
    writeFileSync(join(partDir, 'Taskfile.yml'), "version: '3'\n");

    const violations = checkZeroComments(partDir);
    expect(violations.map((item) => `${item.file}:${item.line}`)).toEqual(['src/index.ts:1']);
  });
});
