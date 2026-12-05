/* =========================================
   DEPENDENCY ANALYZER

   Examines JavaScript and TypeScript files.

   Detects:
   - Imported modules
   - Imported functions
   - Function calls
   - Function-to-function relationships
   - Possible dependencies between files
========================================= */

import * as ts from "https://esm.sh/typescript@5.9.3";

/* =========================================
   GET FUNCTION NAME
========================================= */

function getFunctionName(node) {
  if (node.name) {
    return node.name.getText();
  }

  return "anonymous";
}

/* =========================================
   ANALYZE ONE SOURCE FILE
========================================= */

export function analyzeFileDependencies(file) {
  const sourceFile = ts.createSourceFile(
    file.path,
    file.content,
    ts.ScriptTarget.Latest,
    true,
    /\.(tsx|jsx)$/i.test(file.path)
      ? ts.ScriptKind.TSX
      : /\.ts$/i.test(file.path)
        ? ts.ScriptKind.TS
        : ts.ScriptKind.JS,
  );

  const imports = [];
  const functions = [];

  /* ---------------------------------------
     EXTRACT IMPORTS
  --------------------------------------- */

  function extractImports(node) {
    if (ts.isImportDeclaration(node)) {
      const moduleName = node.moduleSpecifier.text;

      const namedImports = node.importClause?.namedBindings;

      const importedNames = [];

      if (namedImports && ts.isNamedImports(namedImports)) {
        namedImports.elements.forEach((element) => {
          importedNames.push({
            imported: element.propertyName?.text || element.name.text,
            local: element.name.text,
          });
        });
      }

      imports.push({
        filePath: file.path,
        module: moduleName,
        importedNames,
      });
    }

    ts.forEachChild(node, extractImports);
  }

  extractImports(sourceFile);

  /* ---------------------------------------
     EXTRACT FUNCTION CALLS
  --------------------------------------- */

  function collectCalls(node, calls) {
    if (ts.isCallExpression(node)) {
      const expression = node.expression;

      let calledFunction = null;

      if (ts.isIdentifier(expression)) {
        calledFunction = expression.text;
      } else if (ts.isPropertyAccessExpression(expression)) {
        calledFunction = expression.name.text;
      }

      if (calledFunction) {
        calls.push(calledFunction);
      }
    }

    ts.forEachChild(node, (child) => {
      collectCalls(child, calls);
    });
  }

  /* ---------------------------------------
     FIND FUNCTION DECLARATIONS
  --------------------------------------- */

  function visit(node) {
    let name = null;
    let body = null;

    if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) {
      name = getFunctionName(node);
      body = node.body;
    } else if (
      ts.isVariableDeclaration(node) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) ||
        ts.isFunctionExpression(node.initializer))
    ) {
      name = node.name.getText();
      body = node.initializer.body;
    }

    if (name && body) {
      const calls = [];

      collectCalls(body, calls);

      const uniqueCalls = [...new Set(calls)];

      functions.push({
        name,
        filePath: file.path,
        calls: uniqueCalls,
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return {
    filePath: file.path,
    imports,
    functions,
  };
}

/* =========================================
   ANALYZE COMPLETE REPOSITORY
========================================= */

export function analyzeRepositoryDependencies(files = []) {
  const results = files.map((file) => analyzeFileDependencies(file));

  const imports = results.flatMap((result) => result.imports);

  const functions = results.flatMap((result) => result.functions);

  return {
    files: results,
    imports,
    functions,
  };
}

/* =========================================
   BUILD FUNCTION DEPENDENCY GRAPH
========================================= */

export function buildDependencyGraph(analysis) {
  const graph = {};

  analysis.functions.forEach((fn) => {
    const id = `${fn.filePath}:${fn.name}`;

    graph[id] = {
      name: fn.name,
      filePath: fn.filePath,
      dependencies: fn.calls,
    };
  });

  return graph;
}
