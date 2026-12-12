import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { BELGIAN_DATA_FILE, BELGIAN_SOURCE, fetchBelgianLaws } from "./belgian-laws.mjs";

export async function checkBelgianLaws({ oncePerDay = false } = {}) {
  const startedAt = new Date();
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels", dateStyle: "short" }).format(startedAt);
  const previous = JSON.parse(await readFile(BELGIAN_DATA_FILE, "utf8"));
  if (oncePerDay && previous.runs?.[0]?.day === day && previous.runs[0].sources[0].status === "Success") {
    console.log("The Belgian Gazette has already been checked today.");
    return true;
  }

  let data = previous;
  let source;
  try {
    const { through, records } = await fetchBelgianLaws(day, fetch, previous.through);
    if (previous.through && through < previous.through) {
      throw new Error(`Latest indexed edition moved back from ${previous.through} to ${through}`);
    }
    const byNumac = new Map(previous.records.map((entry) => [entry.numac, entry]));
    const fresh = records.filter((entry) => !byNumac.has(entry.numac)).length;
    for (const entry of records) byNumac.set(entry.numac, entry);
    data = {
      checkedOn: day,
      through,
      records: [...byNumac.values()].sort((a, b) => b.publicationDate.localeCompare(a.publicationDate) || a.numac.localeCompare(b.numac)),
    };
    source = {
      ...BELGIAN_SOURCE, status: "Success", discovered: records.length, new: fresh, failed: 0,
      note: `Indexed through ${through}; ${records.length} title matches, ${fresh} new`
    };
  } catch (error) {
    const cause = error.cause?.code;
    source = {
      ...BELGIAN_SOURCE, status: "Failed", discovered: 0, new: 0, failed: 1,
      note: error.message + (cause ? ` (${cause})` : "")
    };
  }
  const run = { startedAt: startedAt.toISOString(), day, sources: [source] };
  await writeFile(BELGIAN_DATA_FILE, JSON.stringify({
    ...data, runs: [run, ...(previous.runs || [])].slice(0, 40)
  }, null, 2) + "\n");
  console.log(source.note);
  return source.status === "Success";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await checkBelgianLaws({ oncePerDay: process.argv.includes("--once-per-day") }) ? 0 : 1;
}
