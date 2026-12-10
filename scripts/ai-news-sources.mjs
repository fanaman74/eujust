import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { DOMParser } from "linkedom";

const parliament = "https://data.europarl.europa.eu";
const adoptedTexts = parliament + "/api/v2/adopted-texts";
const documentId = /^TA-\d+-\d{4}-\d{4}$/;
const pageSize = 1000;
const clean = (text) => text.replace(/\s+/g, " ").trim();

export function parliamentPdf(id) {
  if (!documentId.test(id)) throw new Error("Invalid Parliament text identifier");
  return `${parliament}/distribution/doc/${id}_en.pdf`;
}

async function get(url, accept, fetchPage) {
  const response = await fetchPage(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Parliament returned HTTP ${response.status} for ${url}`);
  return response;
}

export async function discoverDischargeTexts(year, fetchPage = fetch) {
  const seen = new Set();
  const matches = [];
  for (let offset = 0; ; offset += pageSize) {
    const url = new URL(adoptedTexts);
    url.search = new URLSearchParams({ year, language: "en", "sort-by": "doc-id:asc", limit: pageSize, offset });
    const response = await get(url, "application/ld+json", fetchPage);
    if (response.status === 204) return matches;
    const { data } = await response.json();
    if (!Array.isArray(data)) throw new Error(`Invalid adopted-texts response for ${year}`);
    for (const work of data) {
      const { identifier: id, document_date: adoptedOn } = work;
      if (!id || seen.has(id)) throw new Error(`Parliament returned missing or duplicate identifiers for ${year}`);
      seen.add(id);
      const title = work.is_realized_by?.find((expression) => expression.title?.en)?.title.en;
      if (!documentId.test(id) || !title || !/\bdischarge\b/i.test(title) || !/\bjoint undertakings?\b/i.test(title)) continue;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(adoptedOn)) throw new Error(`Adoption date missing for ${id}`);
      matches.push({ id, title, adoptedOn, source: parliamentPdf(id) });
    }
    if (data.length < pageSize) return matches;
  }
}

export async function readAdoptedText(id, fetchPage = fetch) {
  parliamentPdf(id);
  const url = `${parliament}/distribution/doc/${id}_en.xml`;
  const response = await get(url, "application/xml", fetchPage);
  const document = new DOMParser().parseFromString(await response.text(), "text/xml");
  const [, term, year, number] = id.split("-");
  const identifier = clean(document.querySelector("SDOCTA > IDENT")?.textContent || "");
  const sections = [...document.querySelectorAll("TXTLST > DECISION, TXTLST > RESOL, TXTLST > RESOLUTION")];
  if (identifier !== `P${term}_TA(${year})${number}` || !sections.length) {
    throw new Error(`Missing adopted text in the Parliament XML for ${id}`);
  }
  return sections.map((section) => ({
    decision: section.tagName === "DECISION",
    heading: clean(section.querySelector("TI")?.textContent || ""),
    paragraphs: [...section.querySelectorAll("TEXT P")].map((element) => clean(element.textContent)).filter(Boolean)
  }));
}

async function main(args) {
  if (args[0] === "--text") {
    const sections = await readAdoptedText(args[1]);
    // Include the resolution and the operative paragraphs of the decisions.
    // Decision recitals remain available in the linked official text.
    for (const { heading, decision, paragraphs } of sections) {
      console.log(heading);
      console.log(paragraphs.filter((paragraph) => !decision || /^\d+\./.test(paragraph)).join("\n"));
      console.log();
    }
    return;
  }
  const year = new Date().getUTCFullYear();
  const years = args[0] ? [Number(args[0])] : [year - 1, year];
  if (years.some((value) => !Number.isInteger(value) || value < 1999 || value > year)) throw new Error("Invalid adoption year");
  const published = new Set(JSON.parse(await readFile(new URL("../data/ai-news.json", import.meta.url), "utf8")).map(({ id }) => id));
  const matches = (await Promise.all(years.map((value) => discoverDischargeTexts(value)))).flat();
  console.log(JSON.stringify(matches.filter(({ id }) => !published.has(id)).sort((a, b) => a.adoptedOn.localeCompare(b.adoptedOn)), null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
