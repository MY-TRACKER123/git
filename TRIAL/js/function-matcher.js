/* =========================================
   FUNCTION MATCHER

   Compares functions from two repositories.

   Detects:
   - Exact structural matches
   - Possible matching functions
   - Different implementations
   - Functions missing from either project

   Function names are not used as the
   primary matching criteria.
========================================= */

/* -----------------------------------------
   CONVERT FINGERPRINT INTO TOKENS
----------------------------------------- */

function getTokens(fingerprint) {
  return (
    fingerprint.match(
      /[A-Za-z_]+(?=\()|IDENTIFIER|[0-9]+(?:\.[0-9]+)?|[(),]/g,
    ) || []
  );
}

/* -----------------------------------------
   CREATE N-GRAMS

   N-grams help compare code structure
   even when some values have changed.
----------------------------------------- */

function createNgrams(tokens, size = 3) {
  const result = [];

  if (tokens.length < size) {
    return tokens.length ? [tokens.join(" ")] : [];
  }

  for (let i = 0; i <= tokens.length - size; i++) {
    result.push(tokens.slice(i, i + size).join(" "));
  }

  return result;
}

/* -----------------------------------------
   CALCULATE STRUCTURAL SIMILARITY
----------------------------------------- */

function calculateSimilarity(first, second) {
  const firstTokens = getTokens(first);
  const secondTokens = getTokens(second);

  const firstGrams = createNgrams(firstTokens);
  const secondGrams = createNgrams(secondTokens);

  if (!firstGrams.length || !secondGrams.length) {
    return 0;
  }

  const firstCounts = new Map();

  firstGrams.forEach((gram) => {
    firstCounts.set(gram, (firstCounts.get(gram) || 0) + 1);
  });

  let matches = 0;

  secondGrams.forEach((gram) => {
    const count = firstCounts.get(gram) || 0;

    if (count > 0) {
      matches++;
      firstCounts.set(gram, count - 1);
    }
  });

  return (2 * matches) / (firstGrams.length + secondGrams.length);
}

/* -----------------------------------------
   COMPARE TWO FUNCTIONS
----------------------------------------- */

function compareFunctions(main, companion) {
  const similarity = calculateSimilarity(
    main.fingerprint,
    companion.fingerprint,
  );

  const exactStructure = main.fingerprint === companion.fingerprint;

  const sameParameterCount = main.parameterCount === companion.parameterCount;

  // Parameter count is supporting evidence,
  // not proof of equivalent behavior.
  let score = similarity;

  if (sameParameterCount) {
    score += 0.05;
  }

  score = Math.min(score, 1);

  let status = "different-structure";

  if (exactStructure) {
    status = "exact-structure";
  } else if (score >= 0.65) {
    status = "possible-match";
  }

  return {
    mainFunction: main.name,
    mainFile: main.filePath,

    companionFunction: companion.name,
    companionFile: companion.filePath,

    similarity: Math.round(score * 100),
    exactStructure,
    sameParameterCount,

    status,
  };
}

/* -----------------------------------------
   MATCH FUNCTIONS BETWEEN REPOSITORIES
----------------------------------------- */

export function matchFunctions(mainFunctions = [], companionFunctions = []) {
  const candidates = [];

  // Compare every main function against
  // every companion function.
  mainFunctions.forEach((main) => {
    companionFunctions.forEach((companion) => {
      candidates.push(compareFunctions(main, companion));
    });
  });

  // Highest similarity first.
  candidates.sort((a, b) => b.similarity - a.similarity);

  const usedMain = new Set();
  const usedCompanion = new Set();

  const matches = [];

  // Greedy one-to-one matching.
  candidates.forEach((candidate) => {
    if (candidate.similarity < 65) return;

    const mainKey = `${candidate.mainFile}:${candidate.mainFunction}`;

    const companionKey = `${candidate.companionFile}:${candidate.companionFunction}`;

    if (usedMain.has(mainKey) || usedCompanion.has(companionKey)) {
      return;
    }

    usedMain.add(mainKey);
    usedCompanion.add(companionKey);

    matches.push(candidate);
  });

  // Find functions without a match.
  const unmatchedMain = mainFunctions.filter((fn) => {
    const key = `${fn.filePath}:${fn.name}`;
    return !usedMain.has(key);
  });

  const unmatchedCompanion = companionFunctions.filter((fn) => {
    const key = `${fn.filePath}:${fn.name}`;
    return !usedCompanion.has(key);
  });

  return {
    matches,
    unmatchedMain,
    unmatchedCompanion,

    summary: {
      mainFunctions: mainFunctions.length,
      companionFunctions: companionFunctions.length,
      matched: matches.length,
      unmatchedMain: unmatchedMain.length,
      unmatchedCompanion: unmatchedCompanion.length,
    },
  };
}
