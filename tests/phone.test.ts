import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhone } from "../src/lib/phone.ts";

test("normalizePhone accepts Bangladeshi formats and canonicalises", () => {
  for (const v of ["01712345678", "+8801712345678", "8801712345678", "017 1234 5678", "017-1234-5678", "1712345678"]) assert.equal(normalizePhone(v), "01712345678", v);
});
test("normalizePhone rejects invalid numbers", () => {
  for (const v of ["", null, undefined, "12345", "01212345678", "0171234567", "017123456789", "abcdefghijk", "+911234567890"]) assert.equal(normalizePhone(v as string), null, String(v));
});
