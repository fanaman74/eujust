import test from "node:test";
import assert from "node:assert/strict";
import { reconcilePending } from "../pending-snapshot.mjs";

const notices = Array.from({ length: 203 }, (_, i) => ({
  id: String(i), caseNo: "T-" + i, filedISO: "2026-10-01", lawyers: "Counsel"
}));

test("203 to 199 and back retains details without duplicating returning notices", () => {
  const partial = reconcilePending(notices, notices.slice(0, 199));
  assert.equal(partial.status, "Partial");
  assert.equal(partial.discovered, 199);
  assert.equal(partial.failed, 4);
  assert.match(partial.warning, /T-202/);
  assert.deepEqual(partial.cases, notices);
  const restored = reconcilePending(partial.cases, notices);
  assert.equal(restored.status, "Success");
  assert.deepEqual(restored.cases, notices);
});

test("a new notice cannot conceal an omission", () => {
  const fresh = { id: "new", filedISO: "2026-12-01" };
  const result = reconcilePending(notices, [...notices.slice(1), fresh]);
  assert.equal(result.status, "Partial");
  assert.equal(result.cases.length, 204);
  assert.equal(result.cases[0], fresh);
  assert.ok(result.cases.includes(notices[0]));
});

test("reject empty, severely truncated or duplicate results", () => {
  assert.throws(() => reconcilePending([], []));
  assert.throws(() => reconcilePending(notices, notices.slice(0, 100)));
  assert.throws(() => reconcilePending([], [notices[0], notices[0]]));
});
