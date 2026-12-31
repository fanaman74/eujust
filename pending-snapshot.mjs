import fs from "node:fs";

export function readPending(file) {
  try {
    const { cases } = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(cases)) throw new Error("Invalid pending snapshot");
    return cases;
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

// Remove a verified withdrawal from the stored snapshot explicitly.
// A missing query result alone is never evidence of withdrawal.
export function reconcilePending(previous, fetched) {
  if (!fetched.length || fetched.length < previous.length / 2) {
    throw new Error(`pending list shrank from ${previous.length} to ${fetched.length}; kept previous file`);
  }
  const ids = new Set(fetched.map(entry => entry.id));
  if (ids.size !== fetched.length || ids.has(undefined) || ids.has("")) {
    throw new Error("Invalid or duplicate pending notice ID");
  }
  const missing = previous.filter(entry => !ids.has(entry.id));
  const cases = [...fetched, ...missing].sort((a, b) => b.filedISO.localeCompare(a.filedISO));
  return {
    cases,
    status: missing.length ? "Partial" : "Success",
    discovered: fetched.length,
    failed: missing.length,
    warning: missing.length
      ? `Source omitted ${missing.length} notices. Retained pending review: ${missing.map(entry => entry.caseNo).join(", ")}`
      : "",
  };
}
