/* =========================================
   GITHUB API MODULE

   Retrieves commits, compares versions and
   downloads repository source files.
========================================= */

import {
  GITHUB_API,
  GITHUB_RAW,
  SOURCE_CONFIG,
} from "./config.js";

import { getGitHubToken } from "./storage.js";

/* -----------------------------------------
   GITHUB REQUEST HELPER

   Adds the saved token to GitHub API calls.
----------------------------------------- */

async function githubFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/vnd.github+json");
  }

  headers.set("X-GitHub-Api-Version", "2022-11-28");

  const token = getGitHubToken();

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  return fetch(url, {
    ...options,
    headers,
  });
}

/* -----------------------------------------
   HANDLE GITHUB API ERRORS
----------------------------------------- */

async function handleGitHubError(response) {
  const data = await response.json().catch(() => ({}));
  const remaining = response.headers.get("X-RateLimit-Remaining");
  const reset = response.headers.get("X-RateLimit-Reset");

  let message = data.message || "Unknown GitHub error";

  if (remaining === "0" && reset) {
    message +=
      " Rate limit resets at " +
      new Date(Number(reset) * 1000).toLocaleString();
  }

  if (response.status === 401) {
    message += " Check whether your GitHub token is valid.";
  }

  if (response.status === 403 && remaining !== "0") {
    message +=
      " Check token permissions or GitHub access restrictions.";
  }

  throw new Error(`GitHub HTTP ${response.status}: ${message}`);
}

/* -----------------------------------------
   GET LATEST COMMIT
----------------------------------------- */

export async function getLatestCommit(owner, repo, branch = "main") {
  const url =
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/` +
    `${encodeURIComponent(repo)}/commits` +
    `?sha=${encodeURIComponent(branch)}&per_page=1`;

  const response = await githubFetch(url);

  if (!response.ok) {
    await handleGitHubError(response);
  }

  const commits = await response.json();
  return commits[0] || null;
}

/* -----------------------------------------
   COMPARE TWO COMMITS
----------------------------------------- */

export async function compareCommits(owner, repo, oldCommit, newCommit) {
  const url =
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/` +
    `${encodeURIComponent(repo)}/compare/` +
    `${encodeURIComponent(oldCommit)}...${encodeURIComponent(newCommit)}`;

  const response = await githubFetch(url);

  if (!response.ok) {
    await handleGitHubError(response);
  }

  return response.json();
}

/* =========================================
   GET RECENT COMMITS
========================================= */

export async function getRecentCommits(
  owner,
  repo,
  branch = "main",
  limit = 10,
) {
  const url =
    `${GITHUB_API}/repos/${encodeURIComponent(owner)}/` +
    `${encodeURIComponent(repo)}/commits` +
    `?sha=${encodeURIComponent(branch)}&per_page=${limit}`;

  const response = await githubFetch(url);

  if (!response.ok) {
    await handleGitHubError(response);
  }

  return response.json();
}

/* =========================================
   GET REPOSITORY SOURCE

   Downloads JavaScript and TypeScript files
   from one fixed commit, avoiding mixed versions.
========================================= */

export async function getRepositorySource(
  owner,
  repo,
  branch = "main",
  onProgress = () => {},
) {
  onProgress({ percent: 0, stage: "Connecting to GitHub", completed: 0, total: 0 });
  const safeOwner = encodeURIComponent(owner);
  const safeRepo = encodeURIComponent(repo);

  // Resolve the branch to one commit SHA.
  const commitUrl =
    `${GITHUB_API}/repos/${safeOwner}/${safeRepo}/commits/` +
    encodeURIComponent(branch);

  const commitResponse = await githubFetch(commitUrl);

  if (!commitResponse.ok) {
    await handleGitHubError(commitResponse);
  }

  const commit = await commitResponse.json();
  const commitSha = commit.sha;

  onProgress({ percent: 5, stage: "Found latest commit", completed: 0, total: 0 });

  // Read the file tree for that exact commit.
  const treeUrl =
    `${GITHUB_API}/repos/${safeOwner}/${safeRepo}/git/trees/` +
    `${commitSha}?recursive=1`;

  const treeResponse = await githubFetch(treeUrl);

  if (!treeResponse.ok) {
    await handleGitHubError(treeResponse);
  }

  const tree = await treeResponse.json();

  onProgress({ percent: 10, stage: "Reading repository file list", completed: 0, total: 0 });

  if (!Array.isArray(tree.tree)) {
    throw new Error("GitHub returned an invalid repository file tree.");
  }

  const sourceFiles = tree.tree.filter((file) => {
    if (file.type !== "blob") return false;

    const path = file.path.toLowerCase();

    if (
      SOURCE_CONFIG.EXCLUDED_FOLDERS.some((folder) =>
        path.includes(folder.toLowerCase()),
      )
    ) {
      return false;
    }

    return SOURCE_CONFIG.EXTENSIONS.some((extension) =>
      path.endsWith(extension),
    );
  });

  const files = [];
  const skippedFiles = [];
  let totalSize = 0;
  const totalFiles = sourceFiles.length;
  let processedFiles = 0;

  onProgress({
    percent: totalFiles === 0 ? 85 : 10,
    stage: totalFiles === 0 ? "No supported source files found" : "Preparing source downloads",
    completed: 0,
    total: totalFiles,
  });

  for (const file of sourceFiles) {
    if (files.length >= SOURCE_CONFIG.MAX_FILES) {
      skippedFiles.push({
        path: file.path,
        reason: "Maximum file count reached",
      });
      processedFiles += 1;
      onProgress({
        percent: totalFiles === 0 ? 85 : Math.min(85, 10 + Math.round((processedFiles / totalFiles) * 75)),
        stage: `Processing source files (${processedFiles}/${totalFiles})`,
        completed: processedFiles,
        total: totalFiles,
      });
      continue;
    }

    const size = file.size || 0;

    if (size > SOURCE_CONFIG.MAX_FILE_SIZE) {
      skippedFiles.push({
        path: file.path,
        reason: "File exceeds the individual size limit",
      });
      processedFiles += 1;
      onProgress({
        percent: totalFiles === 0 ? 85 : Math.min(85, 10 + Math.round((processedFiles / totalFiles) * 75)),
        stage: `Processing source files (${processedFiles}/${totalFiles})`,
        completed: processedFiles,
        total: totalFiles,
      });
      continue;
    }

    if (totalSize + size > SOURCE_CONFIG.MAX_TOTAL_SIZE) {
      skippedFiles.push({
        path: file.path,
        reason: "Total source download limit reached",
      });
      processedFiles += 1;
      onProgress({
        percent: totalFiles === 0 ? 85 : Math.min(85, 10 + Math.round((processedFiles / totalFiles) * 75)),
        stage: `Processing source files (${processedFiles}/${totalFiles})`,
        completed: processedFiles,
        total: totalFiles,
      });
      continue;
    }

    try {
      let content;

      // With a token, use the authenticated Contents API.
      // Without a token, use raw GitHub for public repositories.
      if (getGitHubToken()) {
        const encodedPath = file.path
          .split("/")
          .map(encodeURIComponent)
          .join("/");

        const contentUrl =
          `${GITHUB_API}/repos/${safeOwner}/${safeRepo}/contents/` +
          `${encodedPath}?ref=${encodeURIComponent(commitSha)}`;

        const contentResponse = await githubFetch(contentUrl, {
          headers: {
            Accept: "application/vnd.github.raw+json",
          },
        });

        if (!contentResponse.ok) {
          await handleGitHubError(contentResponse);
        }

        content = await contentResponse.text();
      } else {
        const encodedPath = file.path
          .split("/")
          .map(encodeURIComponent)
          .join("/");

        const rawUrl =
          `${GITHUB_RAW}/${safeOwner}/${safeRepo}/` +
          `${commitSha}/${encodedPath}`;

        const rawResponse = await fetch(rawUrl);

        if (!rawResponse.ok) {
          throw new Error(`Raw file request failed: ${rawResponse.status}`);
        }

        content = await rawResponse.text();
      }

      files.push({
        path: file.path,
        size,
        content,
      });

      totalSize += size;
    } catch (error) {
      skippedFiles.push({
        path: file.path,
        reason: error.message,
      });
    } finally {
      processedFiles += 1;
      const percent = totalFiles === 0
        ? 85
        : 10 + Math.round((processedFiles / totalFiles) * 75);

      onProgress({
        percent: Math.min(85, percent),
        stage: `Downloading source files (${processedFiles}/${totalFiles})`,
        completed: processedFiles,
        total: totalFiles,
      });
    }
  }

  onProgress({
    percent: 85,
    stage: "Source download complete",
    completed: processedFiles,
    total: totalFiles,
  });

  return {
    repository: `${owner}/${repo}`,
    branch,
    commitSha,
    files,
    skippedFiles,
    treeTruncated: Boolean(tree.truncated),
  };
}
