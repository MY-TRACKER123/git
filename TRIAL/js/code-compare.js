/* =========================================
   CODE COMPARISON CONTROLLER

   Connects all analysis modules and compares
   the main game with the companion app.
========================================= */

import { getRepositorySource } from "./github.js";

import { parseRepository } from "./language-parser.js";

import { matchFunctions } from "./function-matcher.js";

import {
  analyzeRepositoryFormulas,
  compareFormulas,
} from "./formula-analyzer.js";

import {
  analyzeRepositoryDependencies,
  buildDependencyGraph,
} from "./dependency-analyzer.js";

/* =========================================
   ANALYZE ONE REPOSITORY
========================================= */

async function analyzeRepository(owner, repo, branch, onProgress = () => {}) {
  const source = await getRepositorySource(owner, repo, branch, onProgress);

  onProgress({ percent: 88, stage: `Parsing functions in ${source.repository}` });
  const functions = parseRepository(source.files);

  onProgress({ percent: 92, stage: `Analyzing formulas in ${source.repository}` });
  const formulas = analyzeRepositoryFormulas(source.files);

  onProgress({ percent: 96, stage: `Analyzing dependencies in ${source.repository}` });
  const dependencies = analyzeRepositoryDependencies(source.files);

  const dependencyGraph = buildDependencyGraph(dependencies);

  return {
    repository: source.repository,
    branch: source.branch,
    commitSha: source.commitSha,

    files: source.files,
    skippedFiles: source.skippedFiles,

    functions,
    formulas,
    dependencies,
    dependencyGraph,
  };
}

/* =========================================
   COMPARE TWO REPOSITORIES
========================================= */

export async function compareRepositories(
  mainRepository,
  companionRepository,
  onProgress = () => {},
) {
  if (!mainRepository || !companionRepository) {
    throw new Error("Both repositories must be configured.");
  }

  const repositoryProgress = { main: 0, companion: 0 };

  const reportProgress = (repository, progress) => {
    repositoryProgress[repository] = Math.max(
      repositoryProgress[repository],
      Math.min(100, Number(progress.percent) || 0),
    );

    const combinedPercent = Math.round(
      (repositoryProgress.main + repositoryProgress.companion) / 2,
    );

    onProgress({
      percent: Math.min(85, combinedPercent),
      stage: `${repository === "main" ? "Main" : "Companion"} repository: ${progress.stage}`,
      repository,
      repositoryProgress: { ...repositoryProgress },
      completed: progress.completed,
      total: progress.total,
    });
  };

  const [main, companion] = await Promise.all([
    analyzeRepository(
      mainRepository.owner,
      mainRepository.repo,
      mainRepository.branch || "main",
      (progress) => reportProgress("main", progress),
    ),

    analyzeRepository(
      companionRepository.owner,
      companionRepository.repo,
      companionRepository.branch || "main",
      (progress) => reportProgress("companion", progress),
    ),
  ]);

  onProgress({ percent: 88, stage: "Matching functions between repositories" });

  /* ---------------------------------------
     FUNCTION COMPARISON
  --------------------------------------- */

  const functionComparison = matchFunctions(
    main.functions,
    companion.functions,
  );

  onProgress({ percent: 94, stage: "Comparing formulas" });

  /* ---------------------------------------
     FORMULA COMPARISON
  --------------------------------------- */

  const formulaComparison = compareFormulas(main.formulas, companion.formulas);
  onProgress({ percent: 98, stage: "Building comparison report" });

  /* ---------------------------------------
     FINAL REPORT
  --------------------------------------- */

  const report = {
    repositories: {
      main: {
        name: main.repository,
        branch: main.branch,
        commitSha: main.commitSha,
      },

      companion: {
        name: companion.repository,
        branch: companion.branch,
        commitSha: companion.commitSha,
      },
    },

    functionComparison,

    formulaComparison,

    dependencies: {
      main: main.dependencyGraph,
      companion: companion.dependencyGraph,
    },

    sourceSummary: {
      mainFiles: main.files.length,
      companionFiles: companion.files.length,

      mainSkippedFiles: main.skippedFiles,
      companionSkippedFiles: companion.skippedFiles,
    },

    analyzedAt: new Date().toISOString(),
  };

  onProgress({ percent: 100, stage: "Comparison complete" });
  return report;
}
