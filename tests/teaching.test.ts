import test from "node:test";
import assert from "node:assert/strict";
import { countInMonth, countInYear, isValidDate, monthCells, monthRange, parseMonth, shiftMonth } from "../src/lib/teaching.ts";

test("isValidDate accepts real dates only", () => {
  assert.equal(isValidDate("2026-02-28"), true);
  assert.equal(isValidDate("2028-02-29"), true);
  assert.equal(isValidDate("2026-02-29"), false);
  assert.equal(isValidDate("2026-13-01"), false);
  assert.equal(isValidDate("1999-01-01"), false);
  assert.equal(isValidDate("2026-1-1"), false);
  assert.equal(isValidDate("junk"), false);
});

test("parseMonth falls back on bad input", () => {
  assert.equal(parseMonth("2026-12", "2026-01"), "2026-12");
  assert.equal(parseMonth("2026-00", "2026-01"), "2026-01");
  assert.equal(parseMonth("abc", "2026-01"), "2026-01");
  assert.equal(parseMonth(undefined, "2026-01"), "2026-01");
});

test("shiftMonth crosses year boundaries", () => {
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-05", 12), "2027-05");
});

test("monthRange and monthCells", () => {
  assert.deepEqual(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
  const cells = monthCells("2026-12"); // 1 Dec 2026 is a Tuesday => 1 leading filler
  assert.equal(cells[0], null);
  assert.equal(cells[1], "2026-12-01");
  assert.equal(cells.length % 7, 0);
  assert.equal(cells.filter(Boolean).length, 31);
});

test("counts ignore duplicates and other months", () => {
  const d = ["2026-12-01", "2026-12-01", "2026-12-05", "2026-11-30", "2025-12-05"];
  assert.equal(countInMonth(d, "2026-12"), 2);
  assert.equal(countInYear(d, "2026"), 3);
});
