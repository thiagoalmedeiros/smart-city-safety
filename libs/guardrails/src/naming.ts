import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { DEFAULT_SKIPPED_DIRS, collectFiles, toPosixRelative } from './files.ts';

export interface CheckSingleLetterBindingsOptions {
  rootDir: string;
  skippedDirs?: ReadonlySet<string>;
}

function checkIdentifierLength(
  identifier: ts.Identifier | ts.PrivateIdentifier,
  kindLabel: string,
  sourceFile: ts.SourceFile,
  relPath: string,
  violations: string[],
): void {
  const rawName = ts.isPrivateIdentifier(identifier) ? identifier.text.slice(1) : identifier.text;
  if (rawName.length === 1) {
    const position = sourceFile.getLineAndCharacterOfPosition(identifier.getStart(sourceFile));
    violations.push(
      `${relPath}:${position.line + 1}: single-letter ${kindLabel} "${identifier.text}" is not allowed`,
    );
  }
}

function checkBindingName(
  binding: ts.BindingName,
  kindLabel: string,
  sourceFile: ts.SourceFile,
  relPath: string,
  violations: string[],
): void {
  if (ts.isIdentifier(binding)) {
    checkIdentifierLength(binding, kindLabel, sourceFile, relPath, violations);
    return;
  }
  const nestedLabel = kindLabel === 'catch binding' ? 'catch binding' : 'destructuring binding';
  if (ts.isObjectBindingPattern(binding)) {
    for (const element of binding.elements) {
      checkBindingName(element.name, nestedLabel, sourceFile, relPath, violations);
    }
    return;
  }
  if (ts.isArrayBindingPattern(binding)) {
    for (const element of binding.elements) {
      if (ts.isBindingElement(element)) {
        checkBindingName(element.name, nestedLabel, sourceFile, relPath, violations);
      }
    }
  }
}

export function findSingleLetterBindings(relPath: string, content: string): string[] {
  const normalizedRelPath = relPath.replaceAll('\\', '/');
  const sourceFile = ts.createSourceFile(normalizedRelPath, content, ts.ScriptTarget.Latest, true);
  const violations: string[] = [];

  const visitNode = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node)) {
      const label = ts.isCatchClause(node.parent) ? 'catch binding' : 'variable declaration';
      checkBindingName(node.name, label, sourceFile, normalizedRelPath, violations);
    } else if (ts.isFunctionDeclaration(node)) {
      if (node.name !== undefined) {
        checkIdentifierLength(
          node.name,
          'function declaration',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
      for (const param of node.parameters) {
        checkBindingName(
          param.name,
          'function parameter',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
    } else if (ts.isFunctionExpression(node)) {
      if (node.name !== undefined) {
        checkIdentifierLength(
          node.name,
          'function expression',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
      for (const param of node.parameters) {
        checkBindingName(
          param.name,
          'function parameter',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
    } else if (ts.isArrowFunction(node)) {
      for (const param of node.parameters) {
        checkBindingName(param.name, 'arrow parameter', sourceFile, normalizedRelPath, violations);
      }
    } else if (ts.isMethodDeclaration(node)) {
      if (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name)) {
        checkIdentifierLength(
          node.name,
          'method declaration',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
      for (const param of node.parameters) {
        checkBindingName(param.name, 'method parameter', sourceFile, normalizedRelPath, violations);
      }
    } else if (ts.isConstructorDeclaration(node)) {
      for (const param of node.parameters) {
        checkBindingName(
          param.name,
          'constructor parameter',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
    } else if (ts.isGetAccessorDeclaration(node) || ts.isSetAccessorDeclaration(node)) {
      if (ts.isIdentifier(node.name) || ts.isPrivateIdentifier(node.name)) {
        checkIdentifierLength(
          node.name,
          'accessor declaration',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
      for (const param of node.parameters) {
        checkBindingName(
          param.name,
          'accessor parameter',
          sourceFile,
          normalizedRelPath,
          violations,
        );
      }
    } else if (ts.isPropertyDeclaration(node) && ts.isPrivateIdentifier(node.name)) {
      checkIdentifierLength(node.name, 'private field', sourceFile, normalizedRelPath, violations);
    }

    ts.forEachChild(node, visitNode);
  };

  ts.forEachChild(sourceFile, visitNode);
  return violations;
}

export function checkSingleLetterBindings(options: CheckSingleLetterBindingsOptions): string[] {
  const skippedDirs = options.skippedDirs ?? DEFAULT_SKIPPED_DIRS;
  const violations: string[] = [];

  for (const filePath of collectFiles(options.rootDir, ['.ts'], skippedDirs)) {
    const relPath = toPosixRelative(options.rootDir, filePath);
    const content = readFileSync(filePath, 'utf8');
    violations.push(...findSingleLetterBindings(relPath, content));
  }

  return violations;
}
