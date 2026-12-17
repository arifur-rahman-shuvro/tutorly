import { test } from "node:test";
import assert from "node:assert/strict";
import { parseOutline } from "../src/lib/outline.ts";

test("plain lines are chapters, bullets and indents are topics", () => {
  const r = parseOutline("1. Algebra\n- Factors\n- Equations\nGeometry\n  Triangles\n\n");
  assert.deepEqual(r, [{ title: "Algebra", topics: ["Factors", "Equations"] }, { title: "Geometry", topics: ["Triangles"] }]);
});
test("topics before any chapter go to General", () => {
  assert.deepEqual(parseOutline("- Intro"), [{ title: "General", topics: ["Intro"] }]);
});
test("empty input gives nothing", () => assert.deepEqual(parseOutline("  \n"), []));
