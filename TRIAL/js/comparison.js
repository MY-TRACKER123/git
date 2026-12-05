/* =========================================
   CODE COMPARISON ENGINE

   Reads GitHub file differences and identifies:
   - Added lines
   - Removed lines
   - Modified files
   - New files
   - Deleted files
   - Renamed files
========================================= */

/* -----------------------------------------
   ANALYZE ONE FILE
----------------------------------------- */

export function analyzeFile(file) {
  const patch = file.patch || "";

  const lines = patch.split("\n");

  let additions = 0;
  let deletions = 0;

  lines.forEach((line) => {
    // Ignore GitHub diff headers
    if (line.startsWith("+++")) return;
    if (line.startsWith("---")) return;

    if (line.startsWith("+")) {
      additions++;
    }

    if (line.startsWith("-")) {
      deletions++;
    }
  });

  return {
    // Current filename
    filename: file.filename,

    // Previous filename for renamed files
    previousFilename: file.previous_filename || null,

    // GitHub file status
    status: file.status,

    // Line change counts
    additions,
    deletions,

    // Total changes reported by GitHub
    changes: file.changes || 0,

    // Original GitHub patch
    patch,

    // Whether GitHub supplied a patch
    patchAvailable: Boolean(patch),
  };
}

/* -----------------------------------------
   ANALYZE ALL CHANGED FILES
----------------------------------------- */

export function analyzeChanges(files = []) {
  const results = files.map(analyzeFile);

  const summary = {
    addedFiles: 0,
    modifiedFiles: 0,
    removedFiles: 0,
    renamedFiles: 0,

    addedLines: 0,
    removedLines: 0,
  };

  results.forEach((file) => {
    if (file.status === "added") {
      summary.addedFiles++;
    }

    if (file.status === "modified") {
      summary.modifiedFiles++;
    }

    if (file.status === "removed") {
      summary.removedFiles++;
    }

    if (file.status === "renamed") {
      summary.renamedFiles++;
    }

    summary.addedLines += file.additions;
    summary.removedLines += file.deletions;
  });

  return {
    files: results,

    summary,
  };
}

/* =========================================
   FILE CHANGE LABELS
========================================= */

export function getChangeLabel(status) {
  const labels = {
    added: "NEW FILE",
    modified: "MODIFIED",
    removed: "DELETED",
    renamed: "RENAMED",
    copied: "COPIED",
    changed: "CHANGED",
  };

  return labels[status] || "UNKNOWN CHANGE";
}
