import { test } from "node:test";
import assert from "node:assert/strict";
import { parseQuestions } from "../src/lib/exam-import.ts";
import { parseDriveUrl } from "../src/lib/drive.ts";
import { toCsv, fmtMarks } from "../src/lib/utils.ts";
import { fromLocalInput, toLocalInput } from "../src/lib/time.ts";

test("parses starred answers, marks and letters", () => {
  const r = parseQuestions(`1. What is 2 + 2? [2]
A) 3
B) 4 *
C) 5

2. Capital of France?
A. Paris
B. Rome
Answer: A`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions.length, 2);
  assert.deepEqual(r.questions[0], { body: "What is 2 + 2?", marks: 2, options: ["3", "4", "5"], correct: 1 });
  assert.equal(r.questions[1].correct, 0);
  assert.equal(r.questions[1].marks, 1);
});

test("leading star, Q: prefix and multi-line question text", () => {
  const r = parseQuestions(`Q: Solve
x + 1 = 3
A) 1
*B) 2`);
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].body, "Solve\nx + 1 = 3");
  assert.equal(r.questions[0].correct, 1);
});

test("reports problems per question instead of guessing", () => {
  const r = parseQuestions(`1. No answer
A) a
B) b
2. Two answers
A) a *
B) b *
3. One option
A) a *`);
  assert.equal(r.questions.length, 0);
  assert.equal(r.errors.length, 3);
  assert.match(r.errors[0], /Question 1/);
  assert.match(r.errors[1], /more than one/);
  assert.match(r.errors[2], /at least 2/);
});

test("drive links: files, folders, docs, open?id and rejects other hosts", () => {
  const f = parseDriveUrl("https://drive.google.com/file/d/1AbC_dEf-123/view?usp=sharing");
  assert.ok(f.ok && f.type === "file" && f.id === "1AbC_dEf-123" && f.downloadUrl);
  const o = parseDriveUrl("https://drive.google.com/open?id=XYZ123");
  assert.ok(o.ok && o.id === "XYZ123");
  const d = parseDriveUrl("https://docs.google.com/document/d/DOC1/edit?usp=sharing");
  assert.ok(d.ok && d.type === "doc" && d.warning);
  const fo = parseDriveUrl("https://drive.google.com/drive/folders/FOLD9?usp=sharing");
  assert.ok(fo.ok && fo.type === "folder" && fo.downloadUrl === null);
  assert.equal(parseDriveUrl("https://evil.example.com/file/d/abc/view").ok, false);
  assert.equal(parseDriveUrl("http://drive.google.com/file/d/abc/view").ok, false);
  assert.equal(parseDriveUrl("not a url").ok, false);
});

test("csv escapes quotes and neutralises formula injection", () => {
  const out = toCsv([["a", 'he said "hi"'], ["=SUM(A1)", "x,y"]]);
  assert.ok(out.includes('"he said ""hi"""'));
  assert.ok(out.includes("'=SUM(A1)"));
  assert.ok(out.includes('"x,y"'));
});

test("marks format", () => {
  assert.equal(fmtMarks(1.5), "1.5");
  assert.equal(fmtMarks(2), "2");
  assert.equal(fmtMarks(0.25), "0.25");
});

test("Dhaka local time round trip (UTC+6)", () => {
  assert.equal(fromLocalInput("2026-12-16T09:30"), "2026-12-16T03:30:00.000Z");
  assert.equal(toLocalInput("2026-12-16T03:30:00.000Z"), "2026-12-16T09:30");
  assert.equal(fromLocalInput(""), null);
});

import { pickCounted, rankRows, summarize } from "../src/lib/results.ts";

test("counted attempt: first vs best, ties share a rank", () => {
  const a = [
    { student_id: "s1", started_at: "2026-12-01T10:00:00Z", score: 1, time_taken_s: 90 },
    { student_id: "s1", started_at: "2026-12-01T11:00:00Z", score: 4, time_taken_s: 100 },
    { student_id: "s2", started_at: "2026-12-01T10:05:00Z", score: 4, time_taken_s: 80 },
    { student_id: "s3", started_at: "2026-12-01T10:06:00Z", score: 4, time_taken_s: 80 },
  ];
  assert.equal(pickCounted(a, "first").get("s1")!.score, 1);
  assert.equal(pickCounted(a, "best").get("s1")!.score, 4);
  const ranked = rankRows([...pickCounted(a, "best").values()]);
  assert.deepEqual(ranked.map((r) => [r.student_id, r.rank]), [["s2", 1], ["s3", 1], ["s1", 3]]);
  assert.deepEqual(summarize([2, 4, 6]), { highest: 6, lowest: 2, average: 4 });
  assert.deepEqual(summarize([]), { highest: null, lowest: null, average: null });
});
