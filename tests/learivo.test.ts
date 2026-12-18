import test from "node:test";
import assert from "node:assert/strict";
import { learivoWarnings, toLearivo } from "../src/lib/learivo.ts";
import { parseJsonQuestions } from "../src/lib/question-json.ts";
import { buildPrompt, DEFAULT_SPEC } from "../src/lib/ai-prompt.ts";

test("toLearivo copies questions exactly, adds nothing", () => {
  const q = { body: "  2+2?  ", options: ["3", " 4", "5"], correct: 1, explanation: "Because  ", statements: [], marks: 2 };
  const j = JSON.parse(toLearivo([q]));
  assert.equal(j.format, "learivo-questions");
  const r = j.questions[0];
  assert.equal(r.stem, "  2+2?  ");
  assert.deepEqual(r.options.map((o: any) => o.text), ["3", " 4", "5"]);
  assert.deepEqual(r.options.map((o: any) => o.correct), [false, true, false]);
  assert.equal(r.explanation, "Because  ");
  assert.deepEqual(Object.keys(r).sort(), ["explanation", "marks", "options", "stem", "type"]);
});

test("statements stay in their own list and are also shown in the stem", () => {
  const j = JSON.parse(toLearivo([{ body: "Which are true?", options: ["i ও ii", "ii ও iii"], correct: 0, explanation: "", statements: ["a", "b"] }]));
  assert.deepEqual(j.questions[0].statements, ["a", "b"]);
  assert.match(j.questions[0].stem, /^Which are true\?\ni\. a\nii\. b$/);
});

test("questions with more than 5 options are not altered, only reported", () => {
  const opts = ["a", "b", "c", "d", "e", "f", "g"];
  const j = JSON.parse(toLearivo([{ body: "Q", options: opts, correct: 6, explanation: "", statements: [] }]));
  assert.equal(j.questions[0].options.length, 7);
  assert.deepEqual(learivoWarnings([{ body: "Q", options: opts, correct: 6, explanation: "", statements: [] }, { body: "R", options: ["x", "y"], correct: 0, explanation: "", statements: [] }]), [1]);
});

test("Tutorly can read its own Learivo export back with the same answer", () => {
  const text = toLearivo([{ body: "Q?", options: ["x", "y", "z", "w"], correct: 2, explanation: "e", statements: [] }]);
  const r = parseJsonQuestions(text);
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].correct, 2);
  assert.equal(r.questions[0].options[2], "z");
});

test("Learivo-style AI replies import, with difficulty and tags", () => {
  const r = parseJsonQuestions('```json\n[{"type":"sba","stem":"Q","options":[{"text":"a","correct":false},{"text":"b","correct":true}],"difficulty":4,"subject":"Bio","tags":["x","x","y"]}]\n```');
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].difficulty, "hard");
  assert.deepEqual(r.questions[0].tags, ["x", "y"]);
});

test("unsupported types and wrong key counts are reported", () => {
  const multi = parseJsonQuestions('[{"type":"multi_select","stem":"Q","options":[{"text":"a","correct":true},{"text":"b","correct":true}]}]');
  assert.match(multi.errors[0], /not supported/);
  const two = parseJsonQuestions('[{"type":"sba","stem":"Q","options":[{"text":"a","correct":true},{"text":"b","correct":true}]}]');
  assert.match(two.errors[0], /more than one/);
  const none = parseJsonQuestions('[{"type":"sba","stem":"Q","options":[{"text":"a"},{"text":"b"}]}]');
  assert.match(none.errors[0], /no option/);
});

test("the AI prompt asks for Tutorly's own JSON structure and types", () => {
  const p = buildPrompt({ ...DEFAULT_SPEC, subject: "Physics", count: 10 });
  assert.match(p, /"questions"/);
  assert.match(p, /"answer": "B"/);
  assert.match(p, /"statements"/);
  assert.doesNotMatch(p, /"stem"|sba|true_false|fill_blank|multi_select|"tags"/);
  assert.match(p, /Physics/);
});

test("Bangla prompt uses ক খ গ ঘ and the example parses with Tutorly's importer", () => {
  const p = buildPrompt({ ...DEFAULT_SPEC, questionLanguage: "Bangla", explanationLanguage: "Bangla", optionCount: 4 });
  const block = p.slice(p.indexOf('{\n  "questions"'));
  const json = block.slice(0, block.lastIndexOf("}") + 1);
  const r = parseJsonQuestions(json);
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions.length, 2);
  assert.equal(r.questions[0].labelStyle, "bn");
  assert.equal(r.questions[1].statements.length, 3);
});

test("single-only prompt leaves statements out", () => {
  const p = buildPrompt({ ...DEFAULT_SPEC, types: ["single"] });
  assert.match(p, /Write only single-answer questions/);
  assert.doesNotMatch(p, /বহুপদী সমাপ্তিসূচক\): a "question" stem/);
});

test("a Learivo export of a multi-statement question reads back without duplicated statements", () => {
  const text = toLearivo([{ body: "Which are true?", options: ["i ও ii", "ii ও iii"], correct: 1, explanation: "", statements: ["a", "b", "c"] }]);
  const r = parseJsonQuestions(text);
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].body, "Which are true?");
  assert.deepEqual(r.questions[0].statements, ["a", "b", "c"]);
});
