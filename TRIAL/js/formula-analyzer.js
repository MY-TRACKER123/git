/* =========================================
   FORMULA ANALYZER

   Extracts mathematical expressions from
   JavaScript and TypeScript source files.

   Detects:
   - Addition
   - Subtraction
   - Multiplication
   - Division
   - Modulo
   - Exponentiation
   - Comparison operators
   - Logical operators

   Preserves numeric values so that different
   multipliers and constants can be detected.
========================================= */

import * as ts from "https://esm.sh/typescript@5.9.3";

/* =========================================
   SUPPORTED OPERATORS
========================================= */

const SUPPORTED_OPERATORS = new Set([
  ts.SyntaxKind.PlusToken,
  ts.SyntaxKind.MinusToken,
  ts.SyntaxKind.AsteriskToken,
  ts.SyntaxKind.SlashToken,
  ts.SyntaxKind.PercentToken,
  ts.SyntaxKind.AsteriskAsteriskToken,

  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,

  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

/* =========================================
   NORMALIZE EXPRESSION

   Ignores identifier names but preserves
   operators and literal values.
========================================= */

function normalizeExpression(node) {
  if (!node) return "";

  if (ts.isIdentifier(node)) {
    return "IDENTIFIER";
  }

  if (ts.isNumericLiteral(node) || ts.isStringLiteral(node)) {
    return `${ts.SyntaxKind[node.kind]}:${node.text}`;
  }

  const children = [];

  ts.forEachChild(node, (child) => {
    children.push(normalizeExpression(child));
  });

  return `${ts.SyntaxKind[node.kind]}(${children.join(",")})`;
}

/* =========================================
   GET OPERATOR NAME
========================================= */

function getOperatorName(kind) {
  return ts.tokenToString(kind) || "unknown";
}

/* =========================================
   EXTRACT FORMULAS FROM ONE FILE
========================================= */

export function analyzeSourceFormulas(file) {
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

  const formulas = [];

  function visit(node) {
    if (
      ts.isBinaryExpression(node) &&
      SUPPORTED_OPERATORS.has(node.operatorToken.kind)
    ) {
      const position = sourceFile.getLineAndCharacterOfPosition(
        node.getStart(sourceFile),
      );

      formulas.push({
        filePath: file.path,

        line: position.line + 1,

        expression: node.getText(sourceFile),

        operator: getOperatorName(node.operatorToken.kind),

        left: node.left.getText(sourceFile),

        right: node.right.getText(sourceFile),

        fingerprint: normalizeExpression(node),
      });
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);

  return formulas;
}

/* =========================================
   ANALYZE MULTIPLE FILES
========================================= */

export function analyzeRepositoryFormulas(files = []) {
  const results = [];

  files.forEach((file) => {
    const formulas = analyzeSourceFormulas(file);

    results.push(...formulas);
  });

  return results;
}

/* =========================================
   COMPARE TWO FORMULAS
========================================= */

export function compareFormulas(mainFormulas = [], companionFormulas = []) {
  const matches = [];
  const unmatchedMain = [];
  const unmatchedCompanion = [];

  const usedCompanion = new Set();

  mainFormulas.forEach((main) => {
    const matchIndex = companionFormulas.findIndex(
      (companion, index) =>
        !usedCompanion.has(index) && companion.fingerprint === main.fingerprint,
    );

    if (matchIndex !== -1) {
      usedCompanion.add(matchIndex);

      const companion = companionFormulas[matchIndex];

      matches.push({
        mainFile: main.filePath,
        mainLine: main.line,
        mainExpression: main.expression,

        companionFile: companion.filePath,
        companionLine: companion.line,
        companionExpression: companion.expression,

        status: "same-structure",
      });
    } else {
      unmatchedMain.push(main);
    }
  });

  companionFormulas.forEach((formula, index) => {
    if (!usedCompanion.has(index)) {
      unmatchedCompanion.push(formula);
    }
  });

  return {
    matches,

    unmatchedMain,

    unmatchedCompanion,

    summary: {
      mainFormulas: mainFormulas.length,
      companionFormulas: companionFormulas.length,
      matchingFormulas: matches.length,
      unmatchedMain: unmatchedMain.length,
      unmatchedCompanion: unmatchedCompanion.length,
    },
  };
}
