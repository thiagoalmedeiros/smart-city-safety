import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import ts from 'typescript';
import { toPosixRelative } from './files.ts';

export interface CheckDeprecatedApisOptions {
  rootDir: string;
  tsconfigFiles?: readonly string[];
}

export function checkDeprecatedApis(options: CheckDeprecatedApisOptions): string[] {
  const rootDir = resolve(options.rootDir);
  const tsconfigFiles = options.tsconfigFiles ?? ['tsconfig.json'];
  const deprecatedUsages: string[] = [];

  for (const configFile of tsconfigFiles) {
    const configPath = resolve(rootDir, configFile);
    const configResult = ts.readConfigFile(configPath, ts.sys.readFile);
    if (configResult.error !== undefined) {
      const errorMessage = ts.flattenDiagnosticMessageText(configResult.error.messageText, ' ');
      deprecatedUsages.push(`${configFile}: ${errorMessage}`);
      continue;
    }

    const parsedConfig = ts.parseJsonConfigFileContent(
      configResult.config,
      ts.sys,
      dirname(configPath),
    );
    const serviceHost: ts.LanguageServiceHost = {
      getScriptFileNames: () => parsedConfig.fileNames,
      getScriptVersion: () => '1',
      getScriptSnapshot: (filePath) =>
        ts.sys.fileExists(filePath)
          ? ts.ScriptSnapshot.fromString(readFileSync(filePath, 'utf8'))
          : undefined,
      getCurrentDirectory: () => rootDir,
      getCompilationSettings: () => parsedConfig.options,
      getDefaultLibFileName: (compilerOptions) => ts.getDefaultLibFilePath(compilerOptions),
      fileExists: ts.sys.fileExists,
      readFile: ts.sys.readFile,
      readDirectory: ts.sys.readDirectory,
      directoryExists: ts.sys.directoryExists,
      getDirectories: ts.sys.getDirectories,
    };

    const languageService = ts.createLanguageService(serviceHost, ts.createDocumentRegistry());
    try {
      const program = languageService.getProgram();
      for (const filePath of parsedConfig.fileNames) {
        if (/(?:^|[\\/])node_modules(?:[\\/]|$)/.test(filePath)) {
          continue;
        }
        const sourceFile = program?.getSourceFile(filePath);
        if (sourceFile === undefined) {
          continue;
        }
        for (const diagnostic of languageService.getSuggestionDiagnostics(filePath)) {
          if (diagnostic.code !== 6385 && diagnostic.code !== 6387) {
            continue;
          }
          const position = sourceFile.getLineAndCharacterOfPosition(diagnostic.start);
          const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ');
          deprecatedUsages.push(
            `${toPosixRelative(rootDir, filePath)}:${position.line + 1}:${position.character + 1} TS${diagnostic.code} ${message}`,
          );
        }
      }
    } finally {
      languageService.dispose();
    }
  }

  return deprecatedUsages;
}
