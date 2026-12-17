import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJsonQuestions } from "../src/lib/question-json.ts";

test("parses a single-answer question with explanation", () => {
  const r = parseJsonQuestions('{"questions":[{"question":"2+2?","options":["3","4","5","6"],"answer":"B","marks":2,"explanation":"Because 2+2=4."}]}');
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].correct, 1);
  assert.equal(r.questions[0].marks, 2);
  assert.equal(r.questions[0].explanation, "Because 2+2=4.");
  assert.equal(r.questions[0].labelStyle, "en");
});

test("multi-statement question with Bangla labels", () => {
  const r = parseJsonQuestions(JSON.stringify([{
    question: "নিচের কোনটি সঠিক?",
    statements: ["i. প্রথম", "ii. দ্বিতীয়", "iii) তৃতীয়"],
    options: ["ক. i ও ii", "খ. i ও iii", "গ. ii ও iii", "ঘ. i, ii ও iii"],
    answer: "ঘ",
  }]));
  assert.deepEqual(r.errors, []);
  const q = r.questions[0];
  assert.deepEqual(q.statements, ["প্রথম", "দ্বিতীয়", "তৃতীয়"]);
  assert.deepEqual(q.options, ["i ও ii", "i ও iii", "ii ও iii", "i, ii ও iii"]);
  assert.equal(q.correct, 3);
  assert.equal(q.labelStyle, "bn");
});

test("tolerates code fences and text around the JSON", () => {
  const r = parseJsonQuestions('Here you go:\n```json\n{"questions":[{"question":"Q","options":["a","b"],"answer":"A"}]}\n```\nHope it helps');
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions.length, 1);
});

test("supports 2 to 8 options and rejects the rest", () => {
  const eight = parseJsonQuestions(JSON.stringify([{ question: "Q", options: ["1","2","3","4","5","6","7","8"], answer: "H" }]));
  assert.equal(eight.questions[0].correct, 7);
  const nine = parseJsonQuestions(JSON.stringify([{ question: "Q", options: ["1","2","3","4","5","6","7","8","9"], answer: "A" }]));
  assert.match(nine.errors[0], /2 to 8 options/);
  const one = parseJsonQuestions(JSON.stringify([{ question: "Q", options: ["1"], answer: "A" }]));
  assert.match(one.errors[0], /2 to 8 options/);
});

test("bad answers are reported per question and good ones still import", () => {
  const r = parseJsonQuestions(JSON.stringify([
    { question: "ok", options: ["a", "b"], answer: "B" },
    { question: "numeric", options: ["a", "b"], answer: 2 },
    { question: "outside", options: ["a", "b"], answer: "D" },
    { question: "none", options: ["a", "b"] },
  ]));
  assert.equal(r.questions.length, 1);
  assert.equal(r.errors.length, 3);
  assert.match(r.errors[0], /^Question 2/);
});

test("option text is not stripped unless every option has a label", () => {
  const r = parseJsonQuestions(JSON.stringify([{ question: "Q", options: ["A. Paris", "Rome"], answer: "A" }]));
  assert.equal(r.questions[0].options[0], "A. Paris");
});

test("invalid JSON gives a readable error", () => {
  const r = parseJsonQuestions("{ not json");
  assert.equal(r.questions.length, 0);
  assert.match(r.errors[0], /not valid JSON/);
});

test("object-style options and answer given as option text", () => {
  const r = parseJsonQuestions(JSON.stringify([{ question: "Q", options: { A: "x", B: "y" }, answer: "y" }]));
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].correct, 1);
});
