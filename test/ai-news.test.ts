import assert from "node:assert/strict";
import test from "node:test";
import { discoverDischargeTexts, readAdoptedText } from "../scripts/ai-news-sources.mjs";

test("discovery finds joint undertaking discharge on a later page", async () => {
  const record = (identifier: string, title: string) => ({
    identifier,
    document_date: "2026-04-29",
    is_realized_by: [{ title: { en: title } }]
  });
  const first = Array.from({ length: 1000 }, (_, index) =>
    record(`TA-10-2026-${String(index + 1000).padStart(4, "0")}`, "Discharge 2024: Commission"));
  const second = [
    record("TA-10-2026-0137", "Discharge 2024: Joint Undertakings"),
    record("TA-10-2026-0138", "Discharge 2024: Chips Joint Undertaking"),
    record("TA-10-2026-0139", "Research programme for joint undertakings")
  ];
  const offsets: string[] = [];
  const fetchPage = async (url: URL) => {
    assert.equal(url.searchParams.get("year"), "2026");
    assert.equal(url.searchParams.get("sort-by"), "doc-id:asc");
    const offset = url.searchParams.get("offset")!;
    offsets.push(offset);
    return Response.json({ data: offset === "0" ? first : second });
  };
  const records = await discoverDischargeTexts(2026, fetchPage);
  assert.deepEqual(offsets, ["0", "1000"]);
  assert.deepEqual(records.map(({ id }) => id), ["TA-10-2026-0137", "TA-10-2026-0138"]);
  assert.match(records[0].source, /TA-10-2026-0137_en\.pdf$/);
});

test("reading a discharge package returns decisions and resolution paragraphs", async () => {
  const xml = `<SDOCTA><IDENT><STRING>P10_TA(2026)0137</STRING></IDENT>
    <TXTLST><DECISION><TI>Budget discharge</TI><TEXT><P>1. Grants discharge.</P></TEXT></DECISION></TXTLST>
    <TXTLST><RESOL><TI>Accompanying resolution</TI><TEXT><P>32. Calls for fair staffing.</P></TEXT></RESOL></TXTLST>
  </SDOCTA>`;
  const fetchPage = async () => new Response(xml);
  const sections = await readAdoptedText("TA-10-2026-0137", fetchPage);
  assert.deepEqual(sections.map(({ paragraphs }) => paragraphs), [
    ["1. Grants discharge."], ["32. Calls for fair staffing."]
  ]);
  await assert.rejects(readAdoptedText("TA-10-2026-0138", fetchPage), /Missing adopted text/);
});
