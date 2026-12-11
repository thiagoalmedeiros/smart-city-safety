import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkPartIsolation,
  extractModuleSpecifiers,
  listServicePackageNames,
  parseTaskNames,
} from '../src/index.ts';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dirPath = mkdtempSync(join(tmpdir(), 'guardrails-isolation-'));
  tempDirs.push(dirPath);
  return dirPath;
}

function writeValidTaskfile(partRoot: string): void {
  writeFileSync(
    join(partRoot, 'Taskfile.yml'),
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
      '    cmds: ["npm run typecheck"]',
      '  clean:',
      '    cmds: ["rm -rf node_modules"]',
      '',
    ].join('\n'),
  );
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dirPath = tempDirs.pop();
    if (dirPath !== undefined) {
      rmSync(dirPath, { recursive: true, force: true });
    }
  }
});

describe('parseTaskNames', () => {
  it('extracts task names inside tasks: and stops on subsequent sections', () => {
    const yaml = [
      "version: '3'",
      'vars:',
      '  FOO: bar',
      'tasks:',
      '  install:',
      '    cmds: ["npm ci"]',
      '  test:unit:',
      '    cmds: ["vitest"]',
      'vars_after:',
      '  ignored:',
    ].join('\n');

    expect([...parseTaskNames(yaml)]).toEqual(['install', 'test:unit']);
  });
});

describe('extractModuleSpecifiers', () => {
  it('extracts static imports, exports, import-equals, dynamic imports, require, and type imports', () => {
    const source = [
      "import { alpha } from './alpha.ts';",
      "export { beta } from './beta.ts';",
      "import gamma = require('./gamma.ts');",
      "const dyn = import('./delta.ts');",
      "const req = require('./epsilon.ts');",
      "type Zeta = import('./zeta.ts').Zeta;",
      'void alpha; void gamma; void dyn; void req;',
    ].join('\n');

    expect(extractModuleSpecifiers('src/index.ts', source)).toEqual([
      { specifier: './alpha.ts', line: 1 },
      { specifier: './beta.ts', line: 2 },
      { specifier: './gamma.ts', line: 3 },
      { specifier: './delta.ts', line: 4 },
      { specifier: './epsilon.ts', line: 5 },
      { specifier: './zeta.ts', line: 6 },
    ]);
  });
});

describe('listServicePackageNames', () => {
  it('lists package names from existing service subdirectories and handles missing directories', () => {
    const rootDir = makeTempDir();
    expect(listServicePackageNames(join(rootDir, 'missing'))).toEqual([]);

    const servicesDir = join(rootDir, 'services');
    mkdirSync(join(servicesDir, 'sim'), { recursive: true });
    mkdirSync(join(servicesDir, 'empty'), { recursive: true });
    writeFileSync(join(servicesDir, 'README.md'), 'ignore file');
    writeFileSync(join(servicesDir, 'sim', 'package.json'), JSON.stringify({ name: '@scs/sim' }));
    writeFileSync(join(servicesDir, 'empty', 'package.json'), JSON.stringify({ name: 123 }));

    expect(listServicePackageNames(servicesDir)).toEqual(['@scs/sim']);
  });
});

describe('checkPartIsolation', () => {
  it('validates clean lib, service, and app parts', () => {
    const repoRoot = makeTempDir();
    const libRoot = join(repoRoot, 'libs', 'sample-lib');
    const serviceRoot = join(repoRoot, 'services', 'sim');
    const appRoot = join(repoRoot, 'apps', 'console');

    mkdirSync(join(libRoot, 'src'), { recursive: true });
    writeFileSync(join(libRoot, 'src', 'index.ts'), 'export const libReady = true;\n');
    writeFileSync(join(libRoot, 'tsconfig.json'), '{}');
    writeFileSync(join(libRoot, 'package-lock.json'), '{}');
    writeFileSync(
      join(libRoot, 'package.json'),
      JSON.stringify({
        name: '@scs/sample-lib',
        type: 'module',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: { '.': './dist/index.js' },
        files: ['dist'],
      }),
    );
    writeValidTaskfile(libRoot);

    mkdirSync(join(serviceRoot, 'src'), { recursive: true });
    writeFileSync(join(serviceRoot, 'src', 'index.ts'), 'export const serviceReady = true;\n');
    writeFileSync(join(serviceRoot, 'tsconfig.json'), '{}');
    writeFileSync(join(serviceRoot, 'package-lock.json'), '{}');
    writeFileSync(
      join(serviceRoot, 'package.json'),
      JSON.stringify({
        name: '@scs/sim',
        type: 'module',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: { '.': './dist/index.js' },
        files: ['dist'],
        dependencies: { '@scs/sample-lib': 'file:../../libs/sample-lib' },
      }),
    );
    writeValidTaskfile(serviceRoot);

    mkdirSync(join(appRoot, 'src'), { recursive: true });
    mkdirSync(join(appRoot, 'test'), { recursive: true });
    writeFileSync(
      join(appRoot, 'src', 'main.ts'),
      "import { helper } from './helper.ts';\nvoid helper;\n",
    );
    writeFileSync(join(appRoot, 'src', 'helper.ts'), 'export const helper = 1;\n');
    writeFileSync(
      join(appRoot, 'test', 'app.test.ts'),
      "import { join } from 'node:path';\nvoid join;\n",
    );
    writeFileSync(join(appRoot, 'tsconfig.json'), '{}');
    writeFileSync(join(appRoot, 'package-lock.json'), '{}');
    writeFileSync(join(appRoot, 'package.json'), JSON.stringify({ name: '@scs/console' }));
    writeValidTaskfile(appRoot);

    expect(checkPartIsolation({ partRoot: libRoot, kind: 'lib' })).toEqual([]);
    expect(checkPartIsolation({ partRoot: serviceRoot, kind: 'service' })).toEqual([]);
    expect(checkPartIsolation({ partRoot: appRoot, kind: 'app', repoRoot })).toEqual([]);
  });

  it('reports missing files, invalid manifests, missing tasks, and escaping or forbidden imports', () => {
    const repoRoot = makeTempDir();
    const libRoot = join(repoRoot, 'libs', 'broken-lib');
    const serviceRoot = join(repoRoot, 'services', 'sim');
    const appRoot = join(repoRoot, 'apps', 'console');

    mkdirSync(join(libRoot, 'src'), { recursive: true });
    writeFileSync(
      join(libRoot, 'src', 'bad.ts'),
      "import { outside } from '../../outside.ts';\nvoid outside;\n",
    );
    writeFileSync(
      join(libRoot, 'package.json'),
      JSON.stringify({
        type: 'commonjs',
        main: '',
        exports: [],
        files: [],
        dependencies: { lodash: '^4.0.0' },
      }),
    );
    writeFileSync(
      join(libRoot, 'Taskfile.yml'),
      "version: '3'\ntasks:\n  install:\n    cmds: []\n",
    );

    const libViolations = checkPartIsolation({ partRoot: libRoot, kind: 'lib' });
    expect(libViolations).toEqual([
      'missing required file package-lock.json',
      'missing required file tsconfig.json',
      'missing required file src/index.ts',
      'Taskfile.yml missing task "build"',
      'Taskfile.yml missing task "test"',
      'Taskfile.yml missing task "format"',
      'Taskfile.yml missing task "check"',
      'Taskfile.yml missing task "clean"',
      'package.json must set "type": "module"',
      'package.json must define non-empty "main"',
      'package.json must define non-empty "types"',
      'package.json must define object "exports"',
      'package.json must define non-empty "files"',
      'package.json must not have runtime dependency "lodash"',
      'src/bad.ts:1 relative import "../../outside.ts" escapes part root',
    ]);

    mkdirSync(join(serviceRoot, 'src'), { recursive: true });
    writeFileSync(join(serviceRoot, 'src', 'index.ts'), 'export const serviceVal = 1;\n');
    writeFileSync(join(serviceRoot, 'tsconfig.json'), '{}');
    writeFileSync(join(serviceRoot, 'package-lock.json'), '{}');
    writeFileSync(
      join(serviceRoot, 'package.json'),
      JSON.stringify({
        name: '@scs/sim',
        type: 'module',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: { '.': './dist/index.js' },
        files: ['dist'],
        dependencies: { express: '^5.0.0' },
      }),
    );
    writeValidTaskfile(serviceRoot);

    expect(checkPartIsolation({ partRoot: serviceRoot, kind: 'service' })).toEqual([
      'package.json has non-@scs/* runtime dependency "express"',
    ]);

    writeFileSync(
      join(serviceRoot, 'package.json'),
      JSON.stringify({
        name: '@scs/sim',
        type: 'module',
        main: './dist/index.js',
        types: './dist/index.d.ts',
        exports: { '.': './dist/index.js' },
        files: ['dist'],
        dependencies: ['bad-array'],
      }),
    );
    expect(checkPartIsolation({ partRoot: serviceRoot, kind: 'service' })).toEqual([
      'package.json "dependencies" must be an object',
    ]);

    mkdirSync(join(appRoot, 'src'), { recursive: true });
    writeFileSync(join(appRoot, 'tsconfig.json'), '{}');
    writeFileSync(join(appRoot, 'package-lock.json'), '{}');
    writeFileSync(join(appRoot, 'package.json'), JSON.stringify({ name: '@scs/console' }));
    writeValidTaskfile(appRoot);
    writeFileSync(
      join(appRoot, 'src', 'bad.ts'),
      [
        "import { readFileSync } from 'node:fs';",
        "import { simRun } from '../../../services/sim/src/index.ts';",
        "import { simDirect } from '@scs/sim';",
        "import { simFolder } from 'services/sim';",
        'void readFileSync; void simRun; void simDirect; void simFolder;',
      ].join('\n'),
    );

    expect(checkPartIsolation({ partRoot: appRoot, kind: 'app', repoRoot })).toEqual([
      'src/bad.ts:1 src must not import Node built-in "node:fs"',
      'src/bad.ts:2 relative import "../../../services/sim/src/index.ts" escapes part root',
      'src/bad.ts:2 src import "../../../services/sim/src/index.ts" targets services/',
      'src/bad.ts:3 src must not import service module "@scs/sim"',
      'src/bad.ts:4 src must not import service module "services/sim"',
    ]);
  });
});
