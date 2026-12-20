import test from "node:test";
import assert from "node:assert/strict";
import { hashCode, maskEmail, newCode, newSalt, safeEqual } from "../src/lib/otp.ts";

test("codes are 6 digits and vary", () => {
  const set = new Set<string>();
  for (let i = 0; i < 200; i++) { const c = newCode(); assert.match(c, /^\d{6}$/); set.add(c); }
  assert.ok(set.size > 150);
});
test("hash depends on code and salt", async () => {
  const s = newSalt();
  const a = await hashCode("123456", s);
  assert.equal(a, await hashCode("123456", s));
  assert.notEqual(a, await hashCode("123457", s));
  assert.notEqual(a, await hashCode("123456", newSalt()));
  assert.ok(safeEqual(a, a) && !safeEqual(a, a.slice(0, -1) + "0".repeat(a.endsWith("0") ? 0 : 1) + (a.endsWith("0") ? "1" : "")));
});
test("maskEmail hides most of the name", () => {
  assert.equal(maskEmail("rahim@gmail.com"), "ra***@gmail.com");
  assert.equal(maskEmail("ab@x.com"), "ab*@x.com");
});
