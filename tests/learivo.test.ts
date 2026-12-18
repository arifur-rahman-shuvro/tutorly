import test from "node:test";
import assert from "node:assert/strict";
import { fitOptions, toLearivo } from "../src/lib/learivo.ts";
import { parseJsonQuestions } from "../src/lib/question-json.ts";
import { buildPrompt, DEFAULT_SPEC } from "../src/lib/ai-prompt.ts";

test("toLearivo produces Learivo's import shape", () => {
  const j = JSON.parse(toLearivo([{ body: "2+2?", options: ["3", "4", "5"], correct: 1, explanation: "Because", statements: [] }], { subject: "Math", examYear: 2026 }));
  assert.equal(j.format, "learivo-questions");
  assert.equal(j.version, 1);
  assert.equal(j.questions[0].type, "sba");
  assert.equal(j.questions[0].stem, "2+2?");
  assert.deepEqual(j.questions[0].options.map((o: any) => o.correct), [false, true, false]);
  assert.equal(j.questions[0].subject, "Math");
  assert.equal(j.questions[0].examYear, 2026);
});

test("statements are folded into the stem", () => {
  const j = JSON.parse(toLearivo([{ body: "Which are true?", options: ["i ও ii", "ii ও iii"], correct: 0, explanation: "", statements: ["a", "b"] }]));
  assert.match(j.questions[0].stem, /i\. a\nii\. b/);
});

test("more than 5 options keeps the correct one", () => {
  const f = fitOptions(["a", "b", "c", "d", "e", "f", "g"], 6);
  assert.equal(f.options.length, 5);
  assert.equal(f.options[f.correct], "g");
});

test("Tutorly can read its own Learivo export back", () => {
  const text = toLearivo([{ body: "Q?", options: ["x", "y", "z", "w"], correct: 2, explanation: "e", statements: [] }], { subject: "S", chapter: "C" });
  const r = parseJsonQuestions(text);
  assert.deepEqual(r.errors, []);
  assert.equal(r.questions[0].correct, 2);
  assert.equal(r.questions[0].subject, "S");
  assert.equal(r.questions[0].chapter, "C");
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
