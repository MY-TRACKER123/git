/* =========================================
   GITHUB TRACKER CONFIGURATION
========================================= */

// Main GitHub repository settings
export const GITHUB_CONFIG = {
  owner: "",
  repo: "",
  branch: "main",
};

// GitHub API and source URLs
export const GITHUB_API = "https://api.github.com";
export const GITHUB_RAW = "https://raw.githubusercontent.com";

// Local storage keys
export const STORAGE_KEYS = {
  REPOSITORY: "tracker_repository",
  LAST_CHECKED: "tracker_last_checked_commit",
  LAST_CHECK_DATE: "tracker_last_check_date",
  LAST_INTEGRATED: "tracker_last_integrated",
  GITHUB_TOKEN: "tracker_github_token",
};

// Source analysis limits
export const SOURCE_CONFIG = {
  MAX_FILES: 60,
  MAX_FILE_SIZE: 250000,
  MAX_TOTAL_SIZE: 2000000,

  EXTENSIONS: [".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs"],

  EXCLUDED_FOLDERS: [
    "node_modules/",
    "vendor/",
    "dist/",
    "build/",
    "coverage/",
    ".git/",
  ],
};
