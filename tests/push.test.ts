import test from "node:test";
import assert from "node:assert/strict";
import { formatPush } from "../src/lib/push-format.ts";

test("exam notification is split into title/body with actions", () => {
  const m = formatPush({ id: "1", kind: "exam", title: "New exam: Chapter 3 test", link: "/student/exams/9" }, 3, 1000);
  assert.equal(m.title, "📝 New exam");
  assert.equal(m.body, "Chapter 3 test");
  assert.equal(m.url, "/student/exams/9");
  assert.equal(m.unread, 3);
  assert.equal(m.requireInteraction, true);
  assert.deepEqual(m.actions.map((a) => a.action), ["open", "read"]);
});

test("external or missing links fall back to home", () => {
  assert.equal(formatPush({ id: "1", kind: "notice", title: "Hi", link: "https://evil.example" }, 1).url, "/");
  assert.equal(formatPush({ id: "1", kind: "notice", title: "Hi", link: null }, 1).url, "/");
});

test("unknown kind and long body are handled", () => {
  const m = formatPush({ id: "1", kind: "weird", title: "x".repeat(400), link: "/a" }, 0);
  assert.equal(m.title, "🔔 Update");
  assert.ok(m.body.length <= 160);
  assert.equal(m.requireInteraction, false);
});
