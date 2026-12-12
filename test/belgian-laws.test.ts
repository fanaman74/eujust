import test from "node:test";
import assert from "node:assert/strict";
import { fetchBelgianLaws, parseBelgianEdition } from "../belgian-laws.mjs";

function summary(date: string, rows: [string, string][] = [], edition = 1) {
  const articles = rows.map(([numac, title]) => `<a class="list-item--title" href="article.pl?sum_date=${date}&amp;s_editie=${edition}&amp;numac_search=${numac}">${title}</a>`);
  return `<a class="nav__language-button active" href="summary.pl?s_editie=${edition}">FR</a>
    <main><input id="search-date" value="${date}">${articles.join("") ||
      `<p>Pas de sommaire disponible à la date du ${date.split("-").reverse().join("/")}</p>`}</main>`;
}

test("official Gazette summaries preserve NUMAC and filter by instrument and title", () => {
  const date = "2026-11-23";
  const html = summary(date, [
    ["2026A12345", "5 juin 2026. - Loi portant modification du Code pénal et prévention du harcèlement, p. 12345."],
    ["2026000002", "Arrêté royal sur la prévention des risques psychosociaux au travail"],
    ["2026000003", "Avis sur la prévention du harcèlement"],
    ["2026000004", "Loi relative au budget national"]
  ]);
  const { records } = parseBelgianEdition(html, date)!;
  assert.deepEqual(records.map(({ numac }) => numac), ["2026A12345", "2026000002"]);
  assert.equal(records[0].topics.length, 2);
  assert.match(records[0].title, /^Loi .*harcèlement$/);
  assert.equal(records[1].type, "Arrêté royal");
  assert.equal(new URL(records[0].url).searchParams.get("numac_search"), "2026A12345");
  assert.equal(parseBelgianEdition(summary(date), date), null);
  assert.throws(() => parseBelgianEdition(summary(date), "2026-11-24"), /wrong date/);
  assert.throws(() => parseBelgianEdition(summary(date), date, 1), /missing rows/);
  const noticesOnly = summary(date).replace(/<p>.*<\/p>/,
    '<a href="/mopdf/2026/11/23_1.pdf">PDF</a><h2 class="list-title">Avis officiels</h2>');
  assert.deepEqual(parseBelgianEdition(noticesOnly, date, 1), { edition: 1, records: [] });
  assert.throws(() => parseBelgianEdition(noticesOnly.replace("Avis officiels", "Lois, décrets, ordonnances et règlements"), date, 1), /missing rows/);
});

test("the daily check backfills gaps, reads every edition, and rejects stale coverage", async () => {
  const requested: string[] = [];
  const get = async (url: string) => {
    const { searchParams } = new URL(url);
    const date = searchParams.get("sum_date")!;
    const edition = searchParams.get("s_editie");
    requested.push(date);
    if (date === "2026-11-15") return new Response(summary(date, [["2026000005", "Wet over psychosociale risico’s op het werk"]]));
    if (date === "2026-12-01" && !edition) return new Response(summary(date, [["2026000006", "Loi modifiant le Code pénal"]], 2));
    if (date === "2026-12-01") {
      assert.equal(edition, "1");
      const html = summary(date, [["2026000007", "Arrêté royal relatif au harcèlement"]]);
      return new Response(Buffer.from(html, "latin1"), { headers: { "content-type": "text/html; charset=iso-8859-1" } });
    }
    return new Response(summary(date));
  };
  const result = await fetchBelgianLaws("2026-12-02", get, "2026-11-14");
  assert.equal(requested[0], "2026-11-15");
  assert.equal(result.through, "2026-12-01");
  assert.deepEqual(result.records.map(({ numac }) => numac), ["2026000005", "2026000006", "2026000007"]);
  assert.equal(result.records[2].type, "Arrêté royal");
  await assert.rejects(fetchBelgianLaws("2026-12-09", get), /stale/);
});
