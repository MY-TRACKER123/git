/* =========================================
   LANGUAGE PARSER

   Understands JavaScript and TypeScript
   source files using the TypeScript AST.

   Extracts:
   - Function declarations
   - Arrow functions
   - Function expressions
   - Class methods

   Creates structural fingerprints that
   can be compared even when names differ.
========================================= */

import * as ts from "https://esm.sh/typescript@5.9.3";

/* =========================================
   SUPPORTED SOURCE FILES
========================================= */

function isSupportedFile(path) {
  return /\.(js|jsx|ts|tsx|mjs|cjs)$/i.test(path);
}

/* =========================================
   NORMALIZE CODE STRUCTURE
========================================= */

function createFingerprint(node) {
  if (!node) return "";

  // Preserve literal values because they
  // may represent important calculation values.
  if (
    ts.isNumericLiteral(node) ||
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node)
  ) {
    return `${ts.SyntaxKind[node.kind]}:${node.text}`;
  }

  // Ignore variable and function names.
  if (ts.isIdentifier(node)) {
    return "IDENTIFIER";
  }

  // Preserve the structure and operators.
  const kind = ts.SyntaxKind[node.kind];

  const children = [];

  ts.forEachChild(node, (child) => {
    children.push(createFingerprint(child));
  });

  return `${kind}(${children.join(",")})`;
}

/* =========================================
   EXTRACT FUNCTION INFORMATION
========================================= */

function extractFunction(node, filePath, index) {
  let name = `anonymous_${index}`;
  let parameters = [];
  let body = null;

  if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) {
    name = node.name?.getText() || name;
    parameters = node.parameters.map((param) => param.name.getText());
    body = node.body;
  } else if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    parameters = node.parameters.map((param) => param.name.getText());
    body = node.body;
  }

  if (!body) return null;

  const fingerprint = createFingerprint(body);

  return {
    name,
    filePath,
    parameters,
    parameterCount: parameters.length,
    fingerprint,
    isAsync: Boolean(
      node.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword,
      ),
    ),
  };
}

/* =========================================
   PARSE ONE SOURCE FILE
========================================= */

export function parseSourceFile(file) {
  if (!isSupportedFile(file.path)) {
    return [];
  }

  const sourceFile = ts.createSourceFile(
    file.path,
    file.content,
    ts.ScriptTarget.Latest,
    true,
    file.path.endsWith(".tsx") || file.path.endsWith(".jsx")
      ? ts.ScriptKind.TSX
      : file.path.endsWith(".ts")
        ? ts.ScriptKind.TS
        : ts.ScriptKind.JS,
  );

  const functions = [];
  let index = 0;

  function visit(node) {
    let extracted = null;

    // Regular functions and class methods
    if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) {
      extracted = extractFunction(node, file.path, index++);
    }

    // Arrow functions and function expressions
    else if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) ||
        ts.isFunctionExpression(node.initializer))
    ) {
      extracted = extractFunction(
        {
          ...node.initializer,
          name: node.name,
        },
        file.path,
        index++,
      );

      if (extracted) {
        extracted.name = node.name.getText();
      }
    }

    if (extracted) {
      functions.push(extracted);
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return functions;
}

/* =========================================
   PARSE MULTIPLE SOURCE FILES
========================================= */

export function parseRepository(files = []) {
  const results = [];

  files.forEach((file) => {
    const functions = parseSourceFile(file);

    results.push(...functions);
  });

  return results;
}
