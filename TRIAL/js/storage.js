/* =========================================
   LOCAL STORAGE MANAGER

   Saves repository settings and tracking
   checkpoints separately for each repo.
========================================= */

const KEYS = {
  REPOSITORY: "tracker_repository",
  LAST_CHECKED: "tracker_last_checked_commit",
  LAST_CHECK_DATE: "tracker_last_check_date",
  LAST_INTEGRATED: "tracker_last_integrated",
  GITHUB_TOKEN: "tracker_github_token",
};

/* Create a unique key for each repository */
function getRepositoryKey() {
  const settings = getRepositorySettings();

  if (!settings) return null;

  return `${settings.owner}_${settings.repo}`;
}

/* Save repository settings */
export function saveRepository(owner, repo) {
  const data = {
    owner,
    repo,
    branch: "main",
  };

  localStorage.setItem(KEYS.REPOSITORY, JSON.stringify(data));
}

/* Get saved repository settings */
export function getRepositorySettings() {
  const data = localStorage.getItem(KEYS.REPOSITORY);

  return data ? JSON.parse(data) : null;
}

/* Save last checked commit */
export function saveLastChecked(commit) {
  const key = getRepositoryKey();

  if (!key) return;

  localStorage.setItem(`${KEYS.LAST_CHECKED}_${key}`, commit);
}

/* Get last checked commit */
export function getLastChecked() {
  const key = getRepositoryKey();

  if (!key) return null;

  return localStorage.getItem(`${KEYS.LAST_CHECKED}_${key}`);
}

/* Save last check date */
export function saveCheckDate() {
  const key = getRepositoryKey();

  if (!key) return;

  localStorage.setItem(
    `${KEYS.LAST_CHECK_DATE}_${key}`,
    new Date().toISOString(),
  );
}

/* Get last check date */
export function getCheckDate() {
  const key = getRepositoryKey();

  if (!key) return null;

  return localStorage.getItem(`${KEYS.LAST_CHECK_DATE}_${key}`);
}

/* Save last integrated commit */
export function saveLastIntegrated(commit) {
  const key = getRepositoryKey();

  if (!key) return;

  localStorage.setItem(`${KEYS.LAST_INTEGRATED}_${key}`, commit);
}

/* Get last integrated commit */
export function getLastIntegrated() {
  const key = getRepositoryKey();

  if (!key) return null;

  return localStorage.getItem(`${KEYS.LAST_INTEGRATED}_${key}`);
}

/* =========================================
   COMPARISON STATE STORAGE
========================================= */

/* Save comparison report */
export function saveComparisonState(state) {
  const key = getRepositoryKey();

  if (!key) return;

  localStorage.setItem(`tracker_comparison_${key}`, JSON.stringify(state));
}

/* Get saved comparison report */
export function getComparisonState() {
  const key = getRepositoryKey();

  if (!key) return null;

  const data = localStorage.getItem(`tracker_comparison_${key}`);

  if (!data) return null;

  try {
    return JSON.parse(data);
  } catch (error) {
    console.error("Unable to restore comparison:", error);

    return null;
  }
}

/* Clear saved comparison report */
export function clearComparisonState() {
  const key = getRepositoryKey();

  if (!key) return;

  localStorage.removeItem(`tracker_comparison_${key}`);
}

/* =========================================
   SECOND REPOSITORY STORAGE

   Stores another GitHub repository for
   cross-repository code comparison.
========================================= */

/* Save second repository */
export function saveComparisonRepository(owner, repo, branch = "main") {
  const key = getRepositoryKey();

  if (!key) return;

  const data = {
    owner,
    repo,
    branch,
  };

  localStorage.setItem(
    `tracker_comparison_repository_${key}`,
    JSON.stringify(data),
  );
}

/* Get second repository */
export function getComparisonRepository() {
  const key = getRepositoryKey();

  if (!key) return null;

  const data = localStorage.getItem(`tracker_comparison_repository_${key}`);

  return data ? JSON.parse(data) : null;
}

/* Clear second repository */
export function clearComparisonRepository() {
  const key = getRepositoryKey();

  if (!key) return;

  localStorage.removeItem(`tracker_comparison_repository_${key}`);
}


/* =========================================
   GITHUB TOKEN STORAGE

   Stores a fine-grained GitHub token locally
   so API requests can use authenticated limits.
========================================= */

/* Save the user's GitHub token */
export function saveGitHubToken(token) {
  const value = String(token || "").trim();

  if (!value) {
    localStorage.removeItem(KEYS.GITHUB_TOKEN);
    return;
  }

  localStorage.setItem(KEYS.GITHUB_TOKEN, value);
}

/* Read the saved GitHub token */
export function getGitHubToken() {
  return localStorage.getItem(KEYS.GITHUB_TOKEN) || "";
}

/* Remove the saved GitHub token */
export function clearGitHubToken() {
  localStorage.removeItem(KEYS.GITHUB_TOKEN);
}
