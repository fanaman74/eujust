import { parseHTML } from "linkedom";

const SUMMARY = "https://www.ejustice.just.fgov.be/cgi/summary.pl";
const ORIGIN = new URL(SUMMARY).origin;
export const BELGIAN_SOURCE = { key: "belgian-gazette", name: "Belgian Official Gazette — official edition summaries" };
export const BELGIAN_DATA_FILE = "data/belgian-laws.json";
const DAY_MS = 86_400_000;
const clean = (text) => text.replace(/\s+/g, " ").trim();
const fold = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const instrument = /^(?:loi|arrete royal|arrete ministeriel|arrete du gouvernement|decret|ordonnance|wet|koninklijk besluit|ministerieel besluit|besluit van de|decreet|ordonnantie)\b/;
const topics = [
  ["Staff wellbeing and psychosocial risks", /bien[- ]etre (?:au travail|des travailleurs|du personnel)|risques? psychosocia|charge psychosociale|welzijn (?:op het werk|van de werknemers|van het personeel)|psychosociale (?:risico|belasting)|burn[- ]?out/],
  ["Harassment and violence at work", /harcelement|violence au travail|pest(?:en|erijen|gedrag) op het werk|geweld op het werk|belaging/],
  ["Criminal law and sexual misconduct", /code penal|strafwetboek|integrite sexuelle|infractions? sexuelle|violences? sexuelles?|droit penal sexuel|seksue(?:le|el) (?:integriteit|misdr|geweld|grensoverschrijd)|voyeurisme/],
];

export function parseBelgianEdition(html, publicationDate, requestedEdition) {
  const { document } = parseHTML(html);
  const date = document.querySelector("#search-date")?.getAttribute("value");
  if (date !== publicationDate) throw new Error("Gazette summary returned the wrong date for " + publicationDate);

  const rows = [...document.querySelectorAll("main a.list-item--title")];
  if (!rows.length) {
    const printedDate = publicationDate.split("-").reverse().join("/");
    const notice = clean(document.querySelector("main")?.textContent || "");
    if (!requestedEdition && notice.includes("Pas de sommaire disponible à la date du " + printedDate)) return null;
  }

  const selected = document.querySelector("a.nav__language-button.active")?.getAttribute("href");
  const edition = Number(new URL(selected || "", SUMMARY).searchParams.get("s_editie"));
  if (!Number.isSafeInteger(edition) || edition < 1 || (requestedEdition && requestedEdition !== edition)) {
    throw new Error("Gazette summary returned the wrong edition for " + publicationDate);
  }
  if (!rows.length) {
    const pdf = "/mopdf/" + publicationDate.replaceAll("-", "/") + "_" + edition + ".pdf";
    const headings = [...document.querySelectorAll("main h2.list-title")].map((heading) => clean(heading.textContent));
    if (document.querySelector(`main a[href="${pdf}"]`) && headings.length &&
        headings.every((heading) => /^(?:Avis officiels|Les Publications légales et Avis divers)$/i.test(heading))) {
      return { edition, records: [] };
    }
    throw new Error("Gazette summary missing rows for " + publicationDate);
  }

  const records = rows.flatMap((row) => {
    const url = new URL(row.getAttribute("href") || "", SUMMARY);
    const numac = url.searchParams.get("numac_search") || "";
    const headline = clean(row.textContent);
    if (url.origin !== ORIGIN || url.pathname !== "/cgi/article.pl" ||
        url.searchParams.get("sum_date") !== publicationDate || url.searchParams.get("s_editie") !== String(edition) ||
        !/^[0-9]{4}[A-Z0-9][0-9]{5}$/i.test(numac) || !headline) {
      throw new Error("Incomplete Gazette index record for " + publicationDate);
    }
    const title = headline.replace(/^\d{1,2}(?:er)?\s+\p{L}+\s+\d{4}\.?\s*[-–—]\s*/iu, "")
      .replace(/,\s*p\.\s*\d+(?:[.,]\d+)?\.?$/i, "").trim();
    const foldedTitle = fold(title);
    const kind = foldedTitle.match(instrument)?.[0];
    if (!kind) return [];
    const labels = topics.filter(([, pattern]) => pattern.test(foldedTitle)).map(([label]) => label);
    if (!labels.length) return [];
    return [{ numac, type: title.slice(0, kind.length), title, publicationDate, topics: labels, url: url.href }];
  });
  return { edition, records };
}

export async function fetchBelgianLaws(day, fetchPage = fetch, previousThrough) {
  const until = Date.parse(day + "T00:00:00Z");
  const previous = Date.parse(previousThrough + "T00:00:00Z");
  const windowStart = until - 13 * DAY_MS;
  const since = Number.isFinite(previous) ? Math.min(windowStart, previous + DAY_MS) : windowStart;

  async function read(date, edition) {
    const url = new URL(SUMMARY);
    url.search = new URLSearchParams({ language: "fr", sum_date: date });
    if (edition) url.searchParams.set("s_editie", edition);
    const response = await fetchPage(url.href, { signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error("Gazette summary returned HTTP " + response.status + " for " + date);
    const bytes = await response.arrayBuffer();
    const legacy = new TextDecoder("windows-1252").decode(bytes);
    const encoding = response.headers.get("content-type") || "";
    const html = /charset\s*=\s*["']?(?:iso-8859-1|windows-1252)/i.test(encoding + " " + legacy.slice(0, 4096))
      ? legacy : new TextDecoder().decode(bytes);
    return parseBelgianEdition(html, date, edition);
  }

  async function readDay(date) {
    // The undifferentiated summary opens the highest edition published that day.
    const latest = await read(date);
    if (!latest) return null;
    const records = [...latest.records];
    for (let edition = latest.edition - 1; edition > 0; edition--) {
      records.push(...(await read(date, edition)).records);
    }
    return { date, records };
  }

  const dates = [];
  for (let time = since; time <= until; time += DAY_MS) dates.push(new Date(time).toISOString().slice(0, 10));
  const records = new Map();
  let through;
  for (let index = 0; index < dates.length; index += 3) {
    const days = await Promise.all(dates.slice(index, index + 3).map(readDay));
    for (const result of days) {
      if (!result) continue;
      through = result.date;
      for (const entry of result.records) records.set(entry.numac, entry);
    }
  }
  if (!through || until - Date.parse(through + "T00:00:00Z") > 7 * DAY_MS) {
    throw new Error("Gazette index appears stale (latest edition: " + (through || "none in the checked period") + ")");
  }
  return { through, records: [...records.values()] };
}
