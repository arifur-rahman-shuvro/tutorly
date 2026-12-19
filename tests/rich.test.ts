import test from "node:test";
import assert from "node:assert/strict";
import { parseRich } from "../src/lib/rich-parts.ts";

test("plain text stays one text part", () => {
  assert.deepEqual(parseRich("What is 2 + 2?"), [{ t: "text", v: "What is 2 + 2?" }]);
});
test("inline and display math", () => {
  const p = parseRich("Solve $x^2=4$ then $$\\frac{a}{b}$$ ok");
  assert.deepEqual(p.map((x) => x.t), ["text", "math", "text", "math", "text"]);
  assert.equal((p[1] as { v: string }).v, "x^2=4");
  assert.equal((p[3] as { display: boolean }).display, true);
});
test("escaped dollar is literal, not math", () => {
  assert.deepEqual(parseRich("Costs \\$5 and \\$6"), [{ t: "text", v: "Costs $5 and $6" }]);
});
test("only https images are parsed", () => {
  const p = parseRich("see ![fig](https://x.supabase.co/a.png) and ![bad](http://x/a.png)");
  assert.equal(p.filter((x) => x.t === "img").length, 1);
});
