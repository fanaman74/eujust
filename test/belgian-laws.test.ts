import test from "node:test";
import assert from "node:assert/strict";
import { fetchBelgianLaws, parseBelgianEdition } from "../belgian-laws.mjs";

function row(type: string, title: string, numac: string) {
  return `<a class="doclink day_list"><span class="cell type">${type}</span><span class="cell maintitle">${title}</span><span class="cell numac">${numac}</span></a>`;
}

test("Belgian legislation matching preserves source metadata and excludes unrelated notices", () => {
  const html = `<div id="day_table">
    ${row("loi", "Modification du Code pénal et prévention du harcèlement", "2026A12345")}
    ${row("arrêté royal", "Prévention des risques psychosociaux au travail", "2026000002")}
    ${row("avis", "Prévention du harcèlement", "2026000003")}
    ${row("loi", "Budget national", "2026000004")}
  </div>`;
  const records = parseBelgianEdition(html, "2026-11-23");
  assert.deepEqual(records.map(({ numac }) => numac), ["2026A12345", "2026000002"]);
  assert.equal(records[0].topics.length, 2);
  assert.equal(new URL(records[0].url).searchParams.get("pub_date"), "26-11-23");
  assert.equal(new URL(records[0].url).searchParams.get("numac"), "2026A12345");
  assert.throws(() => parseBelgianEdition("<html>Unavailable</html>", "2026-11-23"), /missing rows/);
});

test("Belgian Gazette discovery checks across a month boundary and rejects a stale index", async () => {
  const calendar = (date: string) => `<table><tr><td class="validDay"><a href="/fr/pub/${date}.html">Day</a></td></tr></table>`;
  const edition = `<div id="day_table">${row("wet", "Psychosociale risico’s op het werk", "2026000005")}</div>`;
  const fixtures = new Map([
    ["/fr/pub/2026/11.html", calendar("2026/11/30")],
    ["/fr/pub/2026/12.html", calendar("2026/12/01")],
    ["/fr/pub/2026/11/30.html", edition],
    ["/fr/pub/2026/12/01.html", edition],
  ]);
  const get = async (url: string) => {
    const body = fixtures.get(new URL(url).pathname);
    return new Response(body, { status: body ? 200 : 404 });
  };
  const result = await fetchBelgianLaws("2026-12-01", get);
  assert.equal(result.through, "2026-12-01");
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].publicationDate, "2026-12-01");
  await assert.rejects(fetchBelgianLaws("2026-12-09", get), /stale/);
});
