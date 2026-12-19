import test from "node:test";
import assert from "node:assert/strict";
import { waLink } from "../src/lib/whatsapp.ts";

test("waLink targets a Bangladeshi number and encodes the text", () => {
  assert.equal(waLink("Hi & bye", "01712345678"), "https://wa.me/8801712345678?text=Hi%20%26%20bye");
});
test("waLink without a valid number lets the user choose the contact", () => {
  assert.equal(waLink("x", null), "https://wa.me/?text=x");
  assert.equal(waLink("x", "123"), "https://wa.me/?text=x");
});
