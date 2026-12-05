/* =========================================
   CODE TRACKER APPLICATION
========================================= */

import { getLatestCommit, compareCommits, getRecentCommits } from "./github.js";

import {
  saveRepository,
  getRepositorySettings,
  saveLastChecked,
  getLastChecked,
  getLastIntegrated,
  saveLastIntegrated,
  saveCheckDate,
  saveComparisonRepository,
  getComparisonRepository,
  saveComparisonState,
  getComparisonState,
  saveGitHubToken,
  getGitHubToken,
  clearGitHubToken,
} from "./storage.js";

import { analyzeChanges, getChangeLabel } from "./comparison.js";
import { compareRepositories } from "./code-compare.js";

/* =========================================
   HTML ELEMENTS
========================================= */

const ownerInput = document.getElementById("repoOwner");
const repoInput = document.getElementById("repoName");
const saveButton = document.getElementById("saveRepo");
const checkButton = document.getElementById("checkUpdates");
const integratedButton = document.getElementById("markIntegrated");

const statusText = document.getElementById("status");
const latestCommitText = document.getElementById("latestCommit");

const addedText = document.getElementById("added");
const modifiedText = document.getElementById("modified");
const removedText = document.getElementById("removed");
const renamedText = document.getElementById("renamed");

const fileList = document.getElementById("fileList");

const integrationPercent = document.getElementById("integrationPercent");

const integrationBar = document.getElementById("integrationBar");

const integrationCount = document.getElementById("integrationCount");

// Repository information elements
const repositoryDisplay = document.getElementById("repositoryDisplay");

const branchDisplay = document.getElementById("branchDisplay");

/* Latest commit information elements */
const commitMessageText = document.getElementById("commitMessage");

const commitDateText = document.getElementById("commitDate");

const commitHistory = document.getElementById("commitHistory");
/* Comparison Repository Elements */
const compareRepoOwnerInput = document.getElementById("compareRepoOwner");

const compareRepoNameInput = document.getElementById("compareRepoName");

const compareRepoBranchInput = document.getElementById("compareRepoBranch");

const saveComparisonRepoButton = document.getElementById("saveComparisonRepo");
const comparisonRepositoryDisplay = document.getElementById(
  "comparisonRepositoryDisplay",
);
const comparisonBranchDisplay = document.getElementById(
  "comparisonBranchDisplay",
);

/* =========================================
   CODE COMPARISON ELEMENTS
========================================= */

const compareRepositoriesButton = document.getElementById(
  "compareRepositories",
);

const codeCompareStatus = document.getElementById("codeCompareStatus");

const codeCompareResults = document.getElementById("codeCompareResults");

/* Live comparison progress elements */
const comparisonProgress = document.getElementById("comparisonProgress");
const comparisonProgressBar = document.getElementById("comparisonProgressBar");
const comparisonProgressPercent = document.getElementById("comparisonProgressPercent");
const comparisonProgressLabel = document.getElementById("comparisonProgressLabel");
const comparisonProgressDetail = document.getElementById("comparisonProgressDetail");

function updateComparisonProgress(progress) {
  const percent = Math.max(0, Math.min(100, Math.round(progress.percent || 0)));
  comparisonProgress.hidden = false;
  comparisonProgressBar.value = percent;
  comparisonProgressPercent.textContent = `${percent}%`;
  comparisonProgressLabel.textContent = progress.stage || "Working...";
  comparisonProgressDetail.textContent = progress.total > 0
    ? `${progress.completed || 0} of ${progress.total} source files processed`
    : "Please wait while repositories are processed.";
}

/* GitHub token settings elements */
const githubTokenInput = document.getElementById("githubToken");
const saveGitHubTokenButton = document.getElementById("saveGitHubToken");
const removeGitHubTokenButton = document.getElementById("removeGitHubToken");
const githubTokenStatus = document.getElementById("githubTokenStatus");

/* =========================================
   GITHUB TOKEN SETTINGS

   The token is stored only in this browser's
   localStorage. Never commit it to source code.
========================================= */

function updateGitHubTokenStatus() {
  const tokenExists = Boolean(getGitHubToken());

  githubTokenStatus.textContent = tokenExists
    ? "A GitHub token is saved in this browser."
    : "No token saved.";
}

saveGitHubTokenButton.addEventListener("click", () => {
  const token = githubTokenInput.value.trim();

  if (!token) {
    alert("Paste your GitHub token first.");
    return;
  }

  saveGitHubToken(token);
  githubTokenInput.value = "";
  updateGitHubTokenStatus();

  statusText.textContent = "GitHub token saved";
  alert("GitHub token saved in this browser.");
});

removeGitHubTokenButton.addEventListener("click", () => {
  clearGitHubToken();
  githubTokenInput.value = "";
  updateGitHubTokenStatus();

  statusText.textContent = "GitHub token removed";
});

/* =========================================
   APPLICATION STATE
========================================= */

let currentLatestCommit = null;
let currentFiles = [];

/* =========================================
   LOCAL INTEGRATION STORAGE
========================================= */

/* =========================================
   INTEGRATION SESSION KEY
   Each repository comparison has its own
   integration record.
========================================= */

function getIntegrationKey() {
  const settings = getRepositorySettings();

  if (!settings || !currentLatestCommit) {
    return null;
  }

  const baseline = getLastIntegrated() || "initial";

  return [
    "tracker_integrated_files",
    settings.owner,
    settings.repo,
    baseline,
    currentLatestCommit,
  ].join("_");
}

function getIntegratedFiles() {
  const key = getIntegrationKey();

  if (!key) return [];

  return JSON.parse(localStorage.getItem(key) || "[]");
}

function saveIntegratedFiles(files) {
  const key = getIntegrationKey();

  if (!key) return;

  localStorage.setItem(key, JSON.stringify(files));
}

/* =========================================
   UPDATE PROGRESS DISPLAY
========================================= */

function updateIntegrationProgress() {
  const integratedFiles = getIntegratedFiles();

  const total = currentFiles.length;

  const completed = currentFiles.filter((file) =>
    integratedFiles.includes(file.filename),
  ).length;

  const percentage = total ? Math.round((completed / total) * 100) : 0;

  integrationPercent.textContent = `${percentage}%`;
  integrationBar.style.width = `${percentage}%`;

  integrationCount.textContent = `${completed} of ${total} files integrated`;

  // Enable checkpoint only when every file is checked.
  integratedButton.disabled = total === 0 || completed !== total;
}

/* =========================================
   LOAD SAVED REPOSITORY
   Displays saved GitHub repository details.
========================================= */

function loadSavedRepository() {
  const settings = getRepositorySettings();

  if (!settings) {
    repositoryDisplay.textContent = "No repository selected";
    branchDisplay.textContent = "Branch: Not selected";
    return;
  }

  ownerInput.value = settings.owner;
  repoInput.value = settings.repo;

  repositoryDisplay.textContent = `${settings.owner}/${settings.repo}`;

  branchDisplay.textContent = `Branch: ${settings.branch || "main"}`;
}

/* =========================================
   COMPARISON REPOSITORY
========================================= */

/* Load saved comparison repository */
function loadComparisonRepository() {
  const settings = getComparisonRepository();

  if (!settings) {
    comparisonRepositoryDisplay.textContent =
      "No comparison repository selected";

    comparisonBranchDisplay.textContent = "Branch: Not selected";

    return;
  }

  compareRepoOwnerInput.value = settings.owner;
  compareRepoNameInput.value = settings.repo;
  compareRepoBranchInput.value = settings.branch || "main";

  comparisonRepositoryDisplay.textContent = `${settings.owner}/${settings.repo}`;

  comparisonBranchDisplay.textContent = `Branch: ${settings.branch || "main"}`;
}

/* Save comparison repository */
saveComparisonRepoButton.addEventListener("click", () => {
  const owner = compareRepoOwnerInput.value.trim();
  const repo = compareRepoNameInput.value.trim();

  const branch = compareRepoBranchInput.value.trim() || "main";

  if (!owner || !repo) {
    alert("Enter the companion repository owner and name.");
    return;
  }

  saveComparisonRepository(owner, repo, branch);

  loadComparisonRepository();

  statusText.textContent = "Comparison repository saved";
});

/* =========================================
   SAVE REPOSITORY

   Reset old tracking data when switching
   to another repository.
========================================= */

saveButton.addEventListener("click", () => {
  const owner = ownerInput.value.trim();
  const repo = repoInput.value.trim();

  if (!owner || !repo) {
    alert("Enter repository owner and name.");
    return;
  }

  // Save the new repository
  saveRepository(owner, repo);
  loadSavedRepository();

  // Clear previous comparison data
  currentLatestCommit = null;
  currentFiles = [];

  // Reset commit information
  latestCommitText.textContent = "Not checked";
  commitMessageText.textContent = "Waiting for GitHub update...";
  commitDateText.textContent = "Date: Not available";

  // Reset file statistics
  addedText.textContent = "0";
  modifiedText.textContent = "0";
  removedText.textContent = "0";
  renamedText.textContent = "0";

  // Clear previous lists
  fileList.textContent = "Repository changed. Check for updates.";
  commitHistory.textContent = "No commit history loaded.";

  // Reset integration progress
  integratedButton.disabled = true;
  updateIntegrationProgress();

  statusText.textContent = "Repository saved";
});

/* =========================================
   DISPLAY CHANGED FILES
========================================= */

function displayChanges(files) {
  fileList.replaceChildren();

  currentFiles = files;
  // Save comparison for restoration after refresh
  saveComparisonState({
    latestCommit: currentLatestCommit,
    files: currentFiles,
  });
  const integratedFiles = getIntegratedFiles();

  if (!files.length) {
    fileList.textContent = "No file changes found.";
    updateIntegrationProgress();
    return;
  }

  files.forEach((file) => {
    const card = document.createElement("div");

    card.style.padding = "12px";
    card.style.marginBottom = "10px";
    card.style.background = "#0f172a";
    card.style.borderRadius = "8px";

    /* File name and status */
    const title = document.createElement("strong");

    /* Display file change information */
    title.textContent = `${getChangeLabel(file.status)} — ${file.filename}`;

    /* Display previous filename when renamed */
    if (file.previousFilename) {
      const previousName = document.createElement("p");

      previousName.textContent = `Previous name: ${file.previousFilename}`;

      previousName.style.fontSize = "12px";
      previousName.style.color = "#94a3b8";

      card.appendChild(previousName);
    }

    /* Addition and deletion count */
    const stats = document.createElement("p");

    stats.textContent = `+${file.additions} lines | -${file.deletions} lines`;

    /* Integration checkbox */
    const label = document.createElement("label");

    label.style.display = "flex";
    label.style.alignItems = "center";
    label.style.gap = "8px";
    label.style.marginTop = "10px";
    label.style.fontSize = "13px";

    const checkbox = document.createElement("input");

    checkbox.type = "checkbox";
    checkbox.style.width = "auto";
    checkbox.style.margin = "0";

    checkbox.checked = integratedFiles.includes(file.filename);

    checkbox.addEventListener("change", () => {
      const selected = getIntegratedFiles();

      let updated;

      if (checkbox.checked) {
        updated = [...new Set([...selected, file.filename])];
      } else {
        updated = selected.filter((name) => name !== file.filename);
      }

      saveIntegratedFiles(updated);
      updateIntegrationProgress();
    });

    label.append(checkbox, "Integrated");

    card.append(title, stats, label);

    /* Display GitHub code patch */
    if (file.patchAvailable) {
      const patch = document.createElement("pre");

      patch.textContent = file.patch;
      patch.style.whiteSpace = "pre-wrap";
      patch.style.overflowWrap = "anywhere";
      patch.style.fontSize = "11px";
      patch.style.padding = "10px";
      patch.style.background = "#1e293b";
      patch.style.borderRadius = "6px";

      card.appendChild(patch);
    } else {
      const note = document.createElement("p");

      note.textContent = "GitHub did not provide a text patch for this file.";

      card.appendChild(note);
    }

    fileList.appendChild(card);
  });

  updateIntegrationProgress();
}

/* =========================================
   DISPLAY DEVELOPER COMMIT HISTORY
========================================= */

function displayCommitHistory(commits) {
  commitHistory.replaceChildren();

  if (!commits.length) {
    commitHistory.textContent = "No commits found.";
    return;
  }

  commits.forEach((commit) => {
    const card = document.createElement("div");
    card.className = "commit-item";

    // Short commit ID
    const id = document.createElement("strong");
    id.textContent = commit.sha.slice(0, 7);

    // Commit message
    const message = document.createElement("p");
    message.textContent = commit.commit.message.split("\n")[0];

    // Commit date
    const date = document.createElement("small");
    const commitDate = commit.commit.author?.date;

    date.textContent = commitDate
      ? new Date(commitDate).toLocaleString()
      : "Date unavailable";

    // GitHub commit link
    const link = document.createElement("a");
    link.href = commit.html_url;
    link.textContent = "View commit on GitHub";
    link.target = "_blank";
    link.rel = "noopener noreferrer";

    card.append(id, message, date, link);
    commitHistory.appendChild(card);
  });
}

/* =========================================
   CHECK GITHUB UPDATES
========================================= */

checkButton.addEventListener("click", async () => {
  const settings = getRepositorySettings();

  if (!settings) {
    alert("Save your repository first.");
    return;
  }

  try {
    checkButton.disabled = true;
    checkButton.textContent = "Checking...";
    statusText.textContent = "Connecting...";

    const latest = await getLatestCommit(
      settings.owner,
      settings.repo,
      settings.branch,
    );

    /* =========================================
   LOAD COMMIT HISTORY
   History errors should not stop the
   main GitHub update comparison.
========================================= */

    try {
      const commits = await getRecentCommits(
        settings.owner,
        settings.repo,
        settings.branch,
        10,
      );

      displayCommitHistory(commits);
    } catch (historyError) {
      console.error("Commit history error:", historyError);

      commitHistory.textContent =
        "Unable to load commit history. You can still check file updates.";
    }

    if (!latest) {
      throw new Error("No commits found.");
    }

    /* Save latest commit ID */
    currentLatestCommit = latest.sha;

    latestCommitText.textContent = currentLatestCommit.slice(0, 7);

    /* Display developer commit message */
    commitMessageText.textContent = latest.commit.message.split("\n")[0];

    /* Display commit date */
    const date = latest.commit.author.date;

    commitDateText.textContent = date
      ? `Date: ${new Date(date).toLocaleString()}`
      : "Date: Not available";

    const baseline = getLastIntegrated();

    if (!baseline) {
      const approved = confirm(
        "Does your current SFL Tracker project already match the latest GitHub commit?\n\n" +
          "Choose OK only if it does. Otherwise, cancel.",
      );

      if (!approved) {
        statusText.textContent = "Baseline not set";

        fileList.textContent =
          "No baseline saved. Your current project must first be matched to a known GitHub commit.";

        return;
      }

      // Save the confirmed starting version.
      saveLastIntegrated(currentLatestCommit);

      saveLastChecked(currentLatestCommit);
      saveCheckDate();

      fileList.textContent =
        "Initial baseline saved. Future developer updates will be compared against this version.";

      statusText.textContent = "Baseline saved";
      return;
    }

    if (baseline === currentLatestCommit) {
      currentFiles = [];

      addedText.textContent = 0;
      modifiedText.textContent = 0;
      removedText.textContent = 0;
      renamedText.textContent = 0;
      fileList.textContent = "Your integrated version is up to date.";

      saveLastChecked(currentLatestCommit);
      saveCheckDate();

      integratedButton.disabled = true;

      updateIntegrationProgress();

      statusText.textContent = "Up to date";
      return;
    }

    const comparison = await compareCommits(
      settings.owner,
      settings.repo,
      baseline,
      currentLatestCommit,
    );

    const report = analyzeChanges(comparison.files || []);

    addedText.textContent = report.summary.addedFiles;
    modifiedText.textContent = report.summary.modifiedFiles;
    removedText.textContent = report.summary.removedFiles;
    renamedText.textContent = report.summary.renamedFiles;
    displayChanges(report.files);

    saveLastChecked(currentLatestCommit);
    saveCheckDate();

    integratedButton.disabled = report.files.length === 0;

    statusText.textContent = "Comparison complete";
  } catch (error) {
    console.error(error);

    statusText.textContent = "Error";
    fileList.textContent = error.message;
  } finally {
    checkButton.disabled = false;
    checkButton.textContent = "Check for Updates";
  }
});

/* =========================================
   MARK ALL UPDATES AS INTEGRATED
========================================= */

integratedButton.addEventListener("click", () => {
  if (!currentLatestCommit || currentFiles.length === 0) {
    alert("Check for updates first.");
    return;
  }

  const integratedFiles = getIntegratedFiles();

  const allIntegrated = currentFiles.every((file) =>
    integratedFiles.includes(file.filename),
  );

  if (!allIntegrated) {
    alert("Please integrate every changed file first.");
    return;
  }

  const approved = confirm(
    "Have you integrated all these changes into your project?",
  );

  if (!approved) return;

  saveLastIntegrated(currentLatestCommit);

  integratedButton.disabled = true;

  statusText.textContent = "Integration saved";

  fileList.textContent =
    "All listed files marked as integrated. Checkpoint updated.";
});

/* =========================================
   CROSS-REPOSITORY COMPARISON

   Compares game source code against
   companion app source code.
========================================= */

function createReportSection(title, content) {
  const section = document.createElement("div");
  section.style.marginTop = "16px";

  const heading = document.createElement("h4");
  heading.textContent = title;

  section.appendChild(heading);

  if (typeof content === "string") {
    const paragraph = document.createElement("p");
    paragraph.textContent = content;
    section.appendChild(paragraph);
  } else {
    section.appendChild(content);
  }

  return section;
}

/* =========================================
   CREATE REPORT LIST
========================================= */

function createReportList(items, formatter, limit = 20) {
  const list = document.createElement("div");

  if (!items.length) {
    const empty = document.createElement("p");
    empty.textContent = "None found.";
    list.appendChild(empty);
    return list;
  }

  items.slice(0, limit).forEach((item) => {
    const entry = document.createElement("p");
    entry.textContent = formatter(item);
    entry.style.fontSize = "13px";
    entry.style.overflowWrap = "anywhere";

    list.appendChild(entry);
  });

  if (items.length > limit) {
    const remaining = document.createElement("small");
    remaining.textContent = `Showing ${limit} of ${items.length} results.`;

    list.appendChild(remaining);
  }

  return list;
}

/* =========================================
   DISPLAY COMPARISON REPORT
========================================= */

function displayCodeComparison(report) {
  codeCompareResults.replaceChildren();

  const functionData = report.functionComparison;
  const formulaData = report.formulaComparison;

  /* Repository information */

  const repositoryInfo = document.createElement("div");

  repositoryInfo.textContent =
    `Main: ${report.repositories.main.name} | ` +
    `Companion: ${report.repositories.companion.name}`;

  codeCompareResults.appendChild(
    createReportSection("Repositories Compared", repositoryInfo),
  );

  /* Function summary */

  const functionSummary = functionData.summary;

  codeCompareResults.appendChild(
    createReportSection(
      "Function Analysis",
      `Main: ${functionSummary.mainFunctions} | ` +
        `Companion: ${functionSummary.companionFunctions} | ` +
        `Possible matches: ${functionSummary.matched} | ` +
        `Unmatched main: ${functionSummary.unmatchedMain} | ` +
        `Unmatched companion: ${functionSummary.unmatchedCompanion}`,
    ),
  );

  /* Function matches */

  const matchedFunctions = createReportList(
    functionData.matches,
    (item) =>
      `${item.mainFunction} (${item.mainFile}) ↔ ` +
      `${item.companionFunction} (${item.companionFile}) — ` +
      `${item.similarity}% similarity`,
  );

  codeCompareResults.appendChild(
    createReportSection("Potential Function Matches", matchedFunctions),
  );

  /* Unmatched main functions */

  const unmatchedMainFunctions = createReportList(
    functionData.unmatchedMain,
    (item) => `${item.name} — ${item.filePath}`,
  );

  codeCompareResults.appendChild(
    createReportSection(
      "Unmatched Main Game Functions",
      unmatchedMainFunctions,
    ),
  );

  /* Unmatched companion functions */

  const unmatchedCompanionFunctions = createReportList(
    functionData.unmatchedCompanion,
    (item) => `${item.name} — ${item.filePath}`,
  );

  codeCompareResults.appendChild(
    createReportSection(
      "Unmatched Companion Functions",
      unmatchedCompanionFunctions,
    ),
  );

  /* Formula summary */

  const formulaSummary = formulaData.summary;

  codeCompareResults.appendChild(
    createReportSection(
      "Formula Analysis",
      `Main: ${formulaSummary.mainFormulas} | ` +
        `Companion: ${formulaSummary.companionFormulas} | ` +
        `Same structure: ${formulaSummary.matchingFormulas} | ` +
        `Unmatched main: ${formulaSummary.unmatchedMain} | ` +
        `Unmatched companion: ${formulaSummary.unmatchedCompanion}`,
    ),
  );

  /* Matching formulas */

  const matchedFormulas = createReportList(
    formulaData.matches,
    (item) =>
      `${item.mainExpression} ↔ ${item.companionExpression} ` +
      `(${item.mainFile}:${item.mainLine} ↔ ` +
      `${item.companionFile}:${item.companionLine})`,
  );

  codeCompareResults.appendChild(
    createReportSection("Matching Formulas", matchedFormulas),
  );

  /* Unmatched formulas */

  const unmatchedMainFormulas = createReportList(
    formulaData.unmatchedMain,
    (item) => `${item.expression} — ${item.filePath}:${item.line}`,
  );

  codeCompareResults.appendChild(
    createReportSection("Unmatched Main Game Formulas", unmatchedMainFormulas),
  );

  const unmatchedCompanionFormulas = createReportList(
    formulaData.unmatchedCompanion,
    (item) => `${item.expression} — ${item.filePath}:${item.line}`,
  );

  codeCompareResults.appendChild(
    createReportSection(
      "Unmatched Companion Formulas",
      unmatchedCompanionFormulas,
    ),
  );

  /* Dependency summary */

  const mainDependencies = Object.keys(report.dependencies.main).length;

  const companionDependencies = Object.keys(
    report.dependencies.companion,
  ).length;

  codeCompareResults.appendChild(
    createReportSection(
      "Dependency Analysis",
      `Main game functions analyzed: ${mainDependencies} | ` +
        `Companion app functions analyzed: ${companionDependencies}`,
    ),
  );

  /* Source file summary */

  const sourceSummary = report.sourceSummary;

  codeCompareResults.appendChild(
    createReportSection(
      "Source Files",
      `Main files: ${sourceSummary.mainFiles} | ` +
        `Companion files: ${sourceSummary.companionFiles} | ` +
        `Skipped main files: ${sourceSummary.mainSkippedFiles.length} | ` +
        `Skipped companion files: ${sourceSummary.companionSkippedFiles.length}`,
    ),
  );

  /* Skipped file warnings */

  const skippedFiles = [
    ...sourceSummary.mainSkippedFiles,
    ...sourceSummary.companionSkippedFiles,
  ];

  if (skippedFiles.length) {
    const skippedList = createReportList(
      skippedFiles,
      (item) => `${item.path} — ${item.reason}`,
    );

    codeCompareResults.appendChild(
      createReportSection("Skipped Files / Warnings", skippedList),
    );
  }

  /* Important limitation */

  codeCompareResults.appendChild(
    createReportSection(
      "Important Note",
      "Similarity and matching formulas are structural clues, " +
        "not proof that two functions behave identically. " +
        "Review possible matches before integrating changes.",
    ),
  );
}

/* =========================================
   RUN CROSS-REPOSITORY COMPARISON
========================================= */

compareRepositoriesButton.addEventListener("click", async () => {
  const main = getRepositorySettings();
  const companion = getComparisonRepository();

  if (!main || !companion) {
    alert("Save both GitHub repositories first.");
    return;
  }

  if (
    main.owner.toLowerCase() === companion.owner.toLowerCase() &&
    main.repo.toLowerCase() === companion.repo.toLowerCase()
  ) {
    alert("Choose two different repositories.");
    return;
  }

  try {
    compareRepositoriesButton.disabled = true;
    compareRepositoriesButton.textContent = "Analyzing...";

    codeCompareStatus.textContent =
      "Downloading source code and analyzing both repositories...";

    codeCompareResults.textContent = "Please wait. This may take some time.";

    comparisonProgress.hidden = false;
    comparisonProgressBar.value = 0;
    comparisonProgressPercent.textContent = "0%";
    comparisonProgressLabel.textContent = "Starting comparison...";
    comparisonProgressDetail.textContent = "Connecting to both repositories.";

    const report = await compareRepositories(
      main,
      companion,
      (progress) => updateComparisonProgress(progress),
    );

    updateComparisonProgress({ percent: 100, stage: "Comparison completed successfully" });
    displayCodeComparison(report);

    codeCompareStatus.textContent = "Repository comparison completed.";

    statusText.textContent = "Code comparison complete";
  } catch (error) {
    console.error("Code comparison error:", error);

    codeCompareStatus.textContent = "Comparison failed: " + error.message;

    comparisonProgress.hidden = false;
    comparisonProgressLabel.textContent = "Comparison stopped";
    comparisonProgressDetail.textContent = "The process did not reach 100%. Check the error above.";

    codeCompareResults.textContent = "Unable to complete repository analysis.";
  } finally {
    compareRepositoriesButton.disabled = false;

    compareRepositoriesButton.textContent = "Compare Repositories";
  }
});

/* =========================================
   INITIALIZE APPLICATION

   Restore saved repository and comparison
   information when the app starts.
========================================= */

function initializeApp() {
  // Show whether a token is already saved.
  updateGitHubTokenStatus();

  // Load saved repository
  loadSavedRepository();
  loadComparisonRepository();
  // Restore last checked commit
  const lastChecked = getLastChecked();

  if (lastChecked) {
    latestCommitText.textContent = lastChecked.slice(0, 7);
  }

  // Restore previous comparison
  const savedComparison = getComparisonState();

  if (
    savedComparison &&
    savedComparison.latestCommit &&
    Array.isArray(savedComparison.files)
  ) {
    // Restore current commit
    currentLatestCommit = savedComparison.latestCommit;

    // Restore file changes and integration checkboxes
    currentFiles = savedComparison.files;

    // Restore file statistics
    addedText.textContent = currentFiles.filter(
      (file) => file.status === "added",
    ).length;

    modifiedText.textContent = currentFiles.filter(
      (file) => file.status === "modified",
    ).length;

    removedText.textContent = currentFiles.filter(
      (file) => file.status === "removed",
    ).length;

    renamedText.textContent = currentFiles.filter(
      (file) => file.status === "renamed",
    ).length;

    // Rebuild changed-file cards
    displayChanges(currentFiles);

    statusText.textContent = "Previous comparison restored";
  } else {
    statusText.textContent = lastChecked ? "Previous check restored" : "Ready";
  }

  // Prepare integration controls
  integratedButton.disabled = true;

  // Restore integration progress
  updateIntegrationProgress();
}

initializeApp();
