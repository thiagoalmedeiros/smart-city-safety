import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  checkPartIsolation,
  extractImportSpecifiers,
  extractVarDefaultList,
  parseTaskfile,
} from '../src/index.ts';

function makeTempDir(prefix: string): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

function writeTaskfile(dirPath: string): void {
  writeFileSync(
    join(dirPath, 'Taskfile.yml'),
    [
      "version: '3'",
      'tasks:',
      '  install:',
      '    cmds: ["npm ci"]',
      '  build:',
      '    cmds: ["npm run build"]',
      '  test:',
      '    cmds: ["npm test"]',
      '  format:',
      '    cmds: ["npm run format"]',
      '  check:',
      '    cmds: ["npm test"]',
      '  clean:',
      '    cmds: ["rm -rf dist"]',
    ].join('\n') + '\n',
  );
}

function writeValidLegoFiles(
  partDir: string,
  pkgName: string,
  dependencies?: Record<string, string>,
): void {
  mkdirSync(join(partDir, 'src'), { recursive: true });
  const pkg: Record<string, unknown> = {
    name: pkgName,
    version: '0.1.0',
    type: 'module',
    main: './dist/index.js',
    types: './dist/index.d.ts',
    exports: {
      '.': {
        types: './dist/index.d.ts',
        default: './dist/index.js',
      },
    },
    files: ['dist'],
  };
  if (dependencies !== undefined) {
    pkg['dependencies'] = dependencies;
  }
  writeFileSync(join(partDir, 'package.json'), JSON.stringify(pkg, null, 2));
  writeFileSync(join(partDir, 'package-lock.json'), '{}');
  writeFileSync(join(partDir, 'tsconfig.json'), '{}');
  writeFileSync(join(partDir, 'src', 'index.ts'), 'export const ready = true;\n');
  writeTaskfile(partDir);
}

function createValidWorkspace(): string {
  const root = makeTempDir('guardrails-iso-');
  const libDir = join(root, 'libs', 'core');
  const svcDir = join(root, 'services', 'api');
  const appDir = join(root, 'apps', 'web');
  const toolDir = join(root, 'tools', 'req-trace');

  writeValidLegoFiles(libDir, '@scs/core');
  writeValidLegoFiles(svcDir, '@scs/api', { '@scs/core': 'file:../../libs/core' });
  writeValidLegoFiles(toolDir, '@scs/req-trace', { '@scs/core': 'file:../../libs/core' });

  mkdirSync(join(appDir, 'src', 'app', 'containers', 'home'), { recursive: true });
  mkdirSync(join(appDir, 'src', 'app', 'services'), { recursive: true });
  writeFileSync(
    join(appDir, 'package.json'),
    JSON.stringify({
      name: '@scs/web',
      dependencies: { '@angular/core': '^22.0.0' },
    }),
  );
  writeFileSync(join(appDir, 'package-lock.json'), '{}');
  writeFileSync(join(appDir, 'tsconfig.json'), '{}');
  writeTaskfile(appDir);
  writeFileSync(join(appDir, 'src', 'app', 'services', 'api.service.ts'), 'export class Api {}\n');
  writeFileSync(
    join(appDir, 'src', 'app', 'containers', 'home', 'home.container.ts'),
    "import { Api } from '../../services/api.service.ts';\nexport { Api };\n",
  );

  writeFileSync(
    join(toolDir, 'Taskfile.yml'),
    [
      "version: '3'",
      'vars:',
      `  TESTS: '{{.TESTS | default "../../libs/core,../../services/api,../../apps/web,../../tools/req-trace"}}'`,
      'tasks:',
      '  install:',
      '    cmds: ["npm ci"]',
      '  build:',
      '    cmds: ["npm run build"]',
      '  test:',
      '    cmds: ["npm test"]',
      '  format:',
      '    cmds: ["npm run format"]',
      '  check:',
      '    cmds: ["npm test"]',
      '  clean:',
      '    cmds: ["rm -rf dist"]',
    ].join('\n') + '\n',
  );

  writeFileSync(
    join(root, 'Taskfile.yml'),
    [
      "version: '3'",
      'includes:',
      '  core:',
      '    taskfile: ./libs/core/Taskfile.yml',
      '    dir: ./libs/core',
      '  api:',
      '    taskfile: ./services/api/Taskfile.yml',
      '    dir: ./services/api',
      '  web:',
      '    taskfile: ./apps/web/Taskfile.yml',
      '    dir: ./apps/web',
      '  trace:',
      '    taskfile: ./tools/req-trace/Taskfile.yml',
      '    dir: ./tools/req-trace',
      'tasks:',
      '  check:',
      '    cmds:',
      '      - task: core:check',
      '      - task: api:check',
      '      - task: web:check',
      '      - task: trace:check',
      '  test:',
      '    cmds:',
      '      - task: core:test',
      '      - task: api:test',
      '      - task: web:test',
      '      - task: trace:test',
      '  clean:',
      '    cmds:',
      '      - task: core:clean',
      '      - task: api:clean',
      '      - task: web:clean',
      '      - task: trace:clean',
    ].join('\n') + '\n',
  );

  return root;
}

describe('REQ-GRD-003 isolation and pluggability', () => {
  it('REQ-GRD-003 passes on a properly isolated and wired workspace', () => {
    const root = createValidWorkspace();
    expect(checkPartIsolation(root)).toEqual([]);
  });

  it('REQ-GRD-003 detects missing part files, exports fields, and required Taskfile tasks', () => {
    const root = createValidWorkspace();
    const badLib = join(root, 'libs', 'broken');
    mkdirSync(join(badLib, 'src'), { recursive: true });
    writeFileSync(join(badLib, 'package.json'), JSON.stringify({ name: '@scs/broken' }));
    writeFileSync(join(badLib, 'Taskfile.yml'), "version: '3'\ntasks:\n  install:\n    cmds: []\n");

    const violations = checkPartIsolation(root);
    const messages = violations.map((item) => item.message);
    expect(messages).toContain('libs/broken: missing package-lock.json');
    expect(messages).toContain('libs/broken: missing tsconfig.json');
    expect(messages).toContain('libs/broken: missing src/index.ts');
    expect(messages).toContain('libs/broken: package.json must set "type": "module"');
    expect(messages).toContain('libs/broken: package.json must define "main"');
    expect(messages).toContain('libs/broken: package.json must define "types"');
    expect(messages).toContain('libs/broken: package.json must define "exports"');
    expect(messages).toContain('libs/broken: package.json must define "files" containing "dist"');
    expect(messages).toContain('libs/broken: Taskfile.yml missing required task "clean"');
  });

  it('REQ-GRD-003 rejects third-party runtime dependencies in libs, services, and tools', () => {
    const root = createValidWorkspace();
    writeValidLegoFiles(join(root, 'libs', 'core'), '@scs/core', { lodash: '^4.0.0' });
    writeValidLegoFiles(join(root, 'services', 'api'), '@scs/api', { express: '^5.0.0' });

    const messages = checkPartIsolation(root).map((item) => item.message);
    expect(messages).toContain(
      'libs/core: libs/* must have zero runtime dependencies (found "lodash")',
    );
    expect(messages).toContain(
      'services/api: services/* may depend only on @scs/* packages (found "express")',
    );
  });

  it('REQ-GRD-003 rejects escaping relative imports and forbidden app imports', () => {
    const root = createValidWorkspace();
    writeFileSync(
      join(root, 'services', 'api', 'src', 'index.ts'),
      [
        "import { ready } from '../../libs/core/src/index.ts';",
        'const sample = "import { noop } from \'../../libs/core/src/index.ts\'";',
        'export { ready, sample };',
      ].join('\n'),
    );
    writeFileSync(
      join(root, 'apps', 'web', 'src', 'bad.ts'),
      [
        "import { readFileSync } from 'node:fs';",
        "import * as apiPkg from '@scs/api';",
        "import { helper } from '../../../services/api/src/index.ts';",
        'export { readFileSync, apiPkg, helper };',
      ].join('\n'),
    );

    const violations = checkPartIsolation(root);
    const messages = violations.map((item) => `${item.file}:${item.line} ${item.message}`);
    expect(messages).toContain(
      'services/api/src/index.ts:1 relative import "../../libs/core/src/index.ts" escapes part services/api',
    );
    expect(messages.some((msg) => msg.includes('services/api/src/index.ts:2'))).toBe(false);
    expect(messages).toContain(
      'apps/web/src/bad.ts:1 app source must not import Node built-in "node:fs"',
    );
    expect(messages).toContain(
      'apps/web/src/bad.ts:2 app source must not import service module "@scs/api"',
    );
    expect(messages).toContain(
      'apps/web/src/bad.ts:3 app source must not import service module "../../../services/api/src/index.ts"',
    );
  });

  it('REQ-GRD-003 rejects missing wiring in root Taskfile and tools/req-trace Taskfile', () => {
    const root = createValidWorkspace();
    writeFileSync(
      join(root, 'Taskfile.yml'),
      [
        "version: '3'",
        'includes:',
        '  core:',
        '    taskfile: ./libs/core/Taskfile.yml',
        '    dir: ./libs/core',
        'tasks:',
        '  check:',
        '    cmds: []',
        '  test:',
        '    cmds: []',
        '  clean:',
        '    cmds: []',
      ].join('\n') + '\n',
    );
    writeFileSync(
      join(root, 'tools', 'req-trace', 'Taskfile.yml'),
      [
        "version: '3'",
        'vars:',
        `  TESTS: '{{.TESTS | default "../../libs/core"}}'`,
        'tasks:',
        '  install:',
        '    cmds: ["npm ci"]',
        '  build:',
        '    cmds: ["npm run build"]',
        '  test:',
        '    cmds: ["npm test"]',
        '  format:',
        '    cmds: ["npm run format"]',
        '  check:',
        '    cmds: ["npm test"]',
        '  clean:',
        '    cmds: ["rm -rf dist"]',
      ].join('\n') + '\n',
    );

    const messages = checkPartIsolation(root).map((item) => item.message);
    expect(messages).toContain('root Taskfile.yml "check" must invoke core:check');
    expect(messages).toContain('root Taskfile.yml "test" must invoke core:test');
    expect(messages).toContain('root Taskfile.yml "clean" must invoke core:clean');
    expect(messages).toContain('root Taskfile.yml missing include for services/api');
    expect(messages).toContain('tools/req-trace/Taskfile.yml TESTS must include services/api');
  });

  it('REQ-GRD-003 extracts static, re-export, dynamic, and side-effect import specifiers', () => {
    const refs = extractImportSpecifiers(
      [
        "import './polyfill.ts';",
        "import { alpha } from './alpha.ts';",
        "export { beta } from './beta.ts';",
        "export type { Gamma } from './gamma.ts';",
        "const lazy = import('./lazy.ts');",
        "const legacy = require('./legacy.cjs');",
        'export { alpha, lazy, legacy };',
      ].join('\n'),
    );
    expect(refs.map((item) => item.specifier)).toEqual([
      './polyfill.ts',
      './alpha.ts',
      './beta.ts',
      './gamma.ts',
      './lazy.ts',
      './legacy.cjs',
    ]);
  });

  it('REQ-GRD-003 handles invalid package.json, missing root Taskfiles, and empty workspace', () => {
    const emptyDir = makeTempDir('guardrails-empty-iso-');
    expect(checkPartIsolation(emptyDir)).toEqual([]);

    const root = makeTempDir('guardrails-missing-root-');
    mkdirSync(join(root, 'libs', 'alpha', 'src'), { recursive: true });
    writeFileSync(join(root, 'libs', 'alpha', 'package.json'), '{invalid-json');
    const messages = checkPartIsolation(root).map((item) => item.message);
    expect(messages).toContain('libs/alpha: missing or invalid package.json');
    expect(messages).toContain('libs/alpha: missing Taskfile.yml');
    expect(messages).toContain('root Taskfile.yml is missing');
    expect(messages).toContain('tools/req-trace/Taskfile.yml is missing');

    const badDeps = makeTempDir('guardrails-bad-deps-');
    mkdirSync(join(badDeps, 'src'), { recursive: true });
    writeFileSync(
      join(badDeps, 'package.json'),
      JSON.stringify({
        name: '@scs/bad',
        type: 'module',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: {},
        files: [],
        dependencies: ['bad'],
      }),
    );
    writeFileSync(join(badDeps, 'package-lock.json'), '{}');
    writeFileSync(join(badDeps, 'tsconfig.json'), '{}');
    writeFileSync(join(badDeps, 'src', 'index.ts'), 'export const value = 1;\n');
    writeFileSync(
      join(badDeps, 'Taskfile.yml'),
      [
        "version: '3'",
        'tasks:',
        '  install:',
        '    deps: [build]',
        '    cmds: []',
        '  build:',
        '    cmds: []',
        '  test:',
        '    cmds: []',
        '  format:',
        '    cmds: []',
        '  check:',
        '    cmds: []',
        '  clean:',
        '    cmds: []',
      ].join('\n') + '\n',
    );
    const badDepsMessages = checkPartIsolation(badDeps).map((item) => item.message);
    expect(badDepsMessages).toContain('.: package.json "dependencies" must be an object');
    expect(badDepsMessages).toContain('.: package.json must define "exports"');
    expect(badDepsMessages).toContain('.: package.json must define "files" containing "dist"');
  });

  it('REQ-GRD-003 checks standalone part directories without root wiring requirements', () => {
    const solo = makeTempDir('guardrails-solo-iso-');
    writeValidLegoFiles(solo, '@scs/solo');
    writeFileSync(join(solo, 'array.json'), '[]');
    expect(checkPartIsolation(solo)).toEqual([]);

    const parsed = parseTaskfile(
      [
        "version: '3'",
        'vars:',
        '  EXTRA: "quoted-value"',
        'includes:',
        '  inline: ./sub/Taskfile.yml',
        'tasks:',
        '  check:',
        '    deps: [install, lint]',
        '    cmds:',
        '      - task: inline:check',
      ].join('\n'),
    );
    expect(parsed.vars.get('EXTRA')).toBe('quoted-value');
    expect(parsed.includes.get('inline')?.taskfile).toBe('./sub/Taskfile.yml');
    expect(parsed.tasks.get('check')?.invokedTasks).toEqual(['install', 'lint', 'inline:check']);
    expect(extractVarDefaultList('libs/core, services/api')).toEqual(['libs/core', 'services/api']);
    const nonObjPkg = makeTempDir('guardrails-array-pkg-');
    writeFileSync(join(nonObjPkg, 'package.json'), '[]');
    expect(
      checkPartIsolation(nonObjPkg).some((item) =>
        item.message.includes('missing or invalid package.json'),
      ),
    ).toBe(true);
  });
});
