import { parseHTML } from "linkedom";

const INDEX = "https://etaamb.openjustice.be";
export const BELGIAN_SOURCE = { key: "belgian-gazette", name: "Belgian Official Gazette — Etaamb publication index" };
export const BELGIAN_DATA_FILE = "data/belgian-laws.json";
const DAY_MS = 86_400_000;
const clean = (text) => text.replace(/\s+/g, " ").trim();
const fold = (text) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const instrument = /^(?:loi|arrete royal|arrete ministeriel|arrete du gouvernement(?: .+)?|decret|ordonnance|wet|koninklijk besluit|ministerieel besluit|besluit van de .+|decreet|ordonnantie)$/;
const topics = [
  ["Staff wellbeing and psychosocial risks", /bien[- ]etre (?:au travail|des travailleurs|du personnel)|risques? psychosocia|charge psychosociale|welzijn (?:op het werk|van de werknemers|van het personeel)|psychosociale (?:risico|belasting)|burn[- ]?out/],
  ["Harassment and violence at work", /harcelement|violence au travail|pest(?:en|erijen|gedrag) op het werk|geweld op het werk|belaging/],
  ["Criminal law and sexual misconduct", /code penal|strafwetboek|integrite sexuelle|infractions? sexuelle|violences? sexuelles?|droit penal sexuel|seksue(?:le|el) (?:integriteit|misdr|geweld|grensoverschrijd)|voyeurisme/],
];

export function parseBelgianEdition(html, publicationDate) {
  const { document } = parseHTML(html);
  const rows = [...document.querySelectorAll("#day_table a.doclink.day_list")];
  if (!rows.length) throw new Error(`Gazette edition index missing rows for ${publicationDate}`);
  const date = publicationDate.split("-").map(Number);
  const gazetteDate = [String(date[0]).slice(2), String(date[1]).padStart(2, "0"), String(date[2]).padStart(2, "0")].join("-");
  return rows.flatMap((row) => {
    const field = (selector) => clean(row.querySelector(selector)?.textContent || "");
    const type = field(".cell.type");
    const title = field(".maintitle");
    const numac = field(".numac");
    if (!type || !title || !/^[0-9]{4}[A-Z0-9][0-9]{5}$/i.test(numac)) {
      throw new Error(`Incomplete Gazette index record for ${publicationDate}`);
    }
    if (!instrument.test(fold(type))) return [];
    const labels = topics.filter(([, pattern]) => pattern.test(fold(title))).map(([label]) => label);
    if (!labels.length) return [];
    const params = new URLSearchParams({ language: "fr", caller: "summary", pub_date: gazetteDate, numac });
    return [{ numac, type, title, publicationDate, topics: labels,
      url: `https://www.ejustice.just.fgov.be/cgi/article_body.pl?${params}` }];
  });
}

export async function fetchBelgianLaws(day, fetchPage = fetch) {
  const until = Date.parse(day + "T00:00:00Z");
  const since = new Date(until - 13 * DAY_MS).toISOString().slice(0, 10);
  const months = [...new Set([since.slice(0, 7), day.slice(0, 7)])];
  const editions = new Set();

  async function read(path, allowMissing = false) {
    const response = await fetchPage(INDEX + path, { signal: AbortSignal.timeout(15_000) });
    if (allowMissing && response.status === 404) return null;
    if (!response.ok) throw new Error(`Gazette index returned HTTP ${response.status} for ${path}`);
    return response.text();
  }

  for (const month of months) {
    const calendar = month.replace("-", "/");
    const html = await read(`/fr/pub/${calendar}.html`, month === day.slice(0, 7) && Number(day.slice(-2)) <= 4);
    if (!html) continue;
    const { document } = parseHTML(html);
    const days = [...document.querySelectorAll("td.validDay a")];
    if (!days.length) throw new Error(`Gazette calendar missing edition links for ${month}`);
    for (const link of days) {
      const href = new URL(link.getAttribute("href"), INDEX);
      const match = href.pathname.match(/^\/fr\/pub\/(\d{4})\/(\d{2})\/(\d{2})\.html$/);
      if (href.origin !== INDEX || !match) continue;
      const stamp = match.slice(1).join("-");
      if (stamp >= since && stamp <= day) editions.add(stamp);
    }
  }
  const dates = [...editions].sort();
  const through = dates.at(-1);
  if (!through || until - Date.parse(through + "T00:00:00Z") > 7 * DAY_MS) {
    throw new Error(`Gazette index appears stale (latest edition: ${through || "none in the 14-day window"})`);
  }

  const records = new Map();
  for (const date of dates) {
    const html = await read(`/fr/pub/${date.replaceAll("-", "/")}.html`);
    for (const entry of parseBelgianEdition(html, date)) records.set(entry.numac, entry);
  }
  return { through, records: [...records.values()] };
}
