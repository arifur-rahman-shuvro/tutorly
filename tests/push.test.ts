import test from "node:test";
import assert from "node:assert/strict";
import { formatPush, safeLink, safeImage } from "../src/lib/push-format.ts";
import { renderNotification, renderLine, KINDS_FOR, PUSH_KINDS } from "../src/lib/notification-templates.ts";
import { inQuietHours, validTimeZone } from "../src/lib/quiet-hours.ts";

test("exam: title, body, actions, persistent", () => {
  const m = formatPush({ id: "1", kind: "exam", title: "New exam: Chapter 3 test", link: "/student/exams/9", params: { item: "Chapter 3 test", type: "exam" } }, { unread: 3, now: 1000 });
  assert.equal(m.title, "📝 New exam");
  assert.equal(m.body, "Chapter 3 test");
  assert.equal(m.url, "/student/exams/9");
  assert.equal(m.requireInteraction, true);
  assert.deepEqual(m.actions.map((a) => a.action), ["open", "read"]);
  assert.deepEqual(m.vibrate, [120, 60, 120]);
});

test("old rows without params still render from the stored title", () => {
  const m = formatPush({ id: "1", kind: "exam", title: "New exam: Old one", link: "/student/exams/1" }, { unread: 1 });
  assert.equal(m.title, "📝 New exam");
  assert.equal(m.body, "Old one");
});

test("Bangla templates", () => {
  const r = renderNotification({ kind: "homework", title: "x", params: { item: "অধ্যায় ২" } }, "bn", "student");
  assert.equal(r.title, "নতুন হোমওয়ার্ক");
  assert.equal(r.body, "অধ্যায় ২");
  assert.equal(renderLine({ kind: "exam_reminder", title: "t", params: { item: "Quiz", when: "30m" } }, "bn"), "৩০ মিনিটে পরীক্ষা শুরু: Quiz");
});

test("teacher homework means a submission, and student names stay off the lock screen", () => {
  const r = renderNotification({ kind: "homework", title: "Rahim submitted HW", params: { name: "Rahim", item: "HW" } }, "en", "teacher");
  assert.equal(r.title, "Homework submitted");
  const q = formatPush({ id: "1", kind: "problem", title: "New question from Rahim", link: "/teacher/problems/1", params: { name: "Rahim" } }, { unread: 1, role: "teacher" });
  assert.ok(!JSON.stringify(q).includes("Rahim"));
});

test("priority: reminders urgent, notes low; quiet hours and prefs silence sound/vibration", () => {
  const r = formatPush({ id: "1", kind: "exam_reminder", title: "t", link: "/student/exams/1", params: { item: "Q", when: "30m" }, priority: "urgent" }, { unread: 1 });
  assert.equal(r.priority, "urgent"); assert.equal(r.requireInteraction, true); assert.equal(r.ttl, 45 * 60);
  const q = formatPush({ id: "1", kind: "exam_reminder", title: "t", link: "/student/exams/1", params: { item: "Q", when: "30m" }, priority: "urgent" }, { unread: 1, quiet: true });
  assert.equal(q.silent, true); assert.deepEqual(q.vibrate, []); assert.equal(q.requireInteraction, false);
  const v = formatPush({ id: "1", kind: "notice", title: "New notice: A", link: "/student/notices", params: { item: "A" } }, { unread: 1, vibrate: false });
  assert.deepEqual(v.vibrate, []); assert.equal(v.silent, false);
  assert.equal(formatPush({ id: "1", kind: "resource", title: "New note: A", link: "/student/library", params: { item: "A" } }, { unread: 1 }).priority, "low");
});

test("links stay inside the person's own area", () => {
  assert.equal(safeLink("/student/exams/1", "student"), "/student/exams/1");
  assert.equal(safeLink("/teacher/students", "student"), "/");
  assert.equal(safeLink("/studentX", "student"), "/");
  assert.equal(safeLink("//evil.example", "student"), "/");
  assert.equal(safeLink("https://evil.example", "teacher"), "/");
  assert.equal(safeLink(null, "teacher"), "/");
});

test("notification images are limited to our public storage", () => {
  const ok = "https://abc.supabase.co/storage/v1/object/public/question-images/a.png";
  assert.equal(safeImage(ok, "abc.supabase.co"), ok);
  assert.equal(safeImage("https://evil.example/storage/v1/object/public/x.png", "abc.supabase.co"), undefined);
  assert.equal(safeImage("http://abc.supabase.co/storage/v1/object/public/x.png", "abc.supabase.co"), undefined);
  assert.equal(safeImage("https://abc.supabase.co/storage/v1/object/sign/x.png", "abc.supabase.co"), undefined);
  assert.equal(safeImage(ok, undefined), undefined);
});

test("quiet hours: overnight, same-day, disabled, time zones", () => {
  const q = { enabled: true, start: "22:00", end: "07:00", tz: "Asia/Dhaka" };
  const at = (utc: string) => new Date(utc);
  assert.equal(inQuietHours(at("2026-12-20T17:00:00Z"), q), true);  // 23:00 Dhaka
  assert.equal(inQuietHours(at("2026-12-20T20:30:00Z"), q), true);  // 02:30 Dhaka
  assert.equal(inQuietHours(at("2026-12-21T01:00:00Z"), q), false); // 07:00 Dhaka is the end
  assert.equal(inQuietHours(at("2026-12-20T06:00:00Z"), q), false); // 12:00 Dhaka
  assert.equal(inQuietHours(at("2026-12-20T06:00:00Z"), { ...q, enabled: false }), false);
  assert.equal(inQuietHours(at("2026-12-20T07:00:00Z"), { enabled: true, start: "13:00", end: "14:00", tz: "Asia/Dhaka" }), true);
  assert.equal(inQuietHours(at("2026-12-20T23:00:00Z"), { enabled: true, start: "22:00", end: "07:00", tz: "UTC" }), true);
  assert.equal(inQuietHours(at("2026-12-20T17:00:00Z"), { ...q, tz: "Not/AZone" }), true); // falls back to Dhaka
  assert.equal(validTimeZone("Asia/Dhaka"), true);
  assert.equal(validTimeZone("nope"), false);
});

test("fee-cycle notifications are localized and can be muted by students", () => {
  const n = {
    id: "cycle-1", kind: "fee_cycle", title: "A new fee payment cycle has started",
    link: "/student/fees",
    params: { item: "Your batch has successfully completed 12 lectures. A new fee payment cycle has started. Please complete your payment at your convenience." },
  };
  const en = formatPush(n, { unread: 1, role: "student", lang: "en" });
  assert.equal(en.title, "💳 New fee cycle started");
  assert.match(en.body, /completed 12 lectures/);
  assert.equal(en.url, "/student/fees");
  const bn = renderNotification(n, "bn", "student");
  assert.equal(bn.title, "নতুন ফি সাইকেল শুরু হয়েছে");
  assert.match(bn.body, /১২টি ক্লাস/);
  assert.ok(PUSH_KINDS.includes("fee_cycle"));
  assert.ok(KINDS_FOR.student.includes("fee_cycle"));
  assert.ok(!KINDS_FOR.teacher.includes("fee_cycle"));
});
