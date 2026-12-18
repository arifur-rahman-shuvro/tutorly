# AI prompt for making questions

The app builds this prompt for you: open **Question bank -> 1. Make an AI prompt**, fill the form and press **Copy prompt**. The form and the prompt wording follow Learivo's prompt maker; the question types (single answer, multi-statement) and the JSON structure are Tutorly's own.

Paste the prompt in an AI chat with your book pages or photos, copy the JSON reply, then paste it in **Question bank -> 2. Add questions**. Exams are built only from the bank.

Example of a generated prompt (Physics, Motion, Class 10, 20 questions):

```text
You are helping me build a private question bank. Write 20 exam-style questions about: Physics > Motion, at the level of: Class 10.
If I attached notes, pages or photos, base the questions on them. Otherwise use well-established textbook knowledge only.

ABOUT THESE QUESTIONS (use this to choose the content; do not add it to the JSON):
- Subject: "Physics"
- Chapter: "Motion"

RULES
- Write the questions and options in English, and the explanations in English.
- Use a sensible mix of single-answer questions and multi-statement questions.
- Every question has EXACTLY 4 options in "options": plain texts without "A)" or "ক." prefixes.
- "answer" is the LETTER of the one correct option: A B C D (E F G H if more options) when "label_style" is "en", or ক খ গ ঘ (ঙ চ ছ জ) when "label_style" is "bn". Every question has exactly ONE correct option.
- "label_style": "bn" for Bangla-medium questions that use ক খ গ ঘ, otherwise "en". "marks" is 1 unless I say otherwise.
- multi-statement (বহুপদী সমাপ্তিসূচক): a "question" stem, then 2 to 8 "statements" (i, ii, iii, ...), and "options" that are combinations of the statements, for example "i ও ii", "i ও iii", "ii ও iii", "i, ii ও iii". Exactly one combination is correct. A multi-statement question normally has 4 combination options, whatever the option count above says. Do not write "i." or "ii." inside the statements; the app adds them. Leave "statements" out of single-answer questions.
- Give every question an "explanation" of one or two sentences saying why the answer is right.

QUALITY STANDARD
Write like an experienced examiner who sets real papers for this exam, not like a textbook summary.
- One question tests one clear point. The stem holds every fact needed, so a well-prepared student can answer without seeing the options.
- STYLE: EXAM SIMULATION. Write the questions the way the REAL exam named above (or, if none is named, the real professional exam for this level and subject) writes them. First decide from the exam name, institution, level and subject what that exam is really like, then follow it:
  * Exams that are almost entirely clinical vignettes (for example UKMLA AKT and PLAB 1: single best answer, age, sex, presentation, findings, then the most likely diagnosis, the next best step or the best management, guided by current UK guidance such as NICE; USMLE Step 1 and Step 2 CK; MRCP Part 1): make nearly every question a vignette of that kind.
  * Exams that are mostly direct (for example Bangladesh MBBS professional exams in the basic science years: short stems, true/false items with several statements, single best answer): make about 60 to 70 percent direct questions such as "The nerve supply of ... is", "Drug of choice for ...", "Investigation of choice in ...", "Characteristic feature of ...", "Normal value of ..."; about 20 to 30 percent short application with one or two lines of data; and at most 10 percent full cases (almost none in anatomy, physiology or biochemistry).
  * Mixed exams (for example final professional, NEET-PG, INI-CET, FCPS part 1): roughly half direct or short-application and half clinical cases, leaning clinical for clinical subjects.
  * Use the question formats that exam really uses, within the allowed types (single answer and multi-statement): for example UKMLA AKT and PLAB 1 are single best answer only, so use single-answer questions and no multi-statement ones; Bangladesh MBBS papers use items with several statements as well as single best answer. This overrides the general advice to mix types.
  * If you are not sure what the exam is like, use a balanced mix and add one line after the code block starting with NOTE: saying what you assumed. Do not guess a style silently.
  * Set the depth to the exam level: a first-year paper tests core facts and mechanisms, a final or licensing paper tests integration, management and judgement. Never write below or above that level, except as the difficulty rule below says.
  * Vary the wording: do not start more than two questions in a row the same way. "All of the following are true EXCEPT" and "Which of the following is NOT ..." are normal exam wording; use them for at most one question in six, with NOT or EXCEPT in capitals.
  * Never claim that a question was in a past paper.
- End the stem with a clear question or instruction, or a lead-in that the options complete.
- Every question has ONE defensible correct answer that a standard textbook or guideline supports. Do not invent facts, numbers, drug doses, names or studies. If you are not sure of an answer, either leave that question out and say why in the NOTE line.
- Wrong options (distractors) must be plausible to a student who half-knows the topic: real, related concepts that are wrong for this exact case. Make them similar in length, wording and detail to the correct option. Do not make the correct option the longest or most detailed one.
- No clues: no grammar that gives the answer away, no repeated words from the stem only in the correct option, no overlapping or duplicate options, no "all of the above", "none of the above", "always" or "never". Put the correct option in a different position from question to question.
- Cover the topic widely: no two questions may test the same point or give away each other's answer. Spread them across the subtopics.
- Difficulty mix: most questions (about 65%) at the normal difficulty of the real exam at this level, about 15% easier openers, and about 20% clearly harder than that: the kind that separate the top candidates (several steps of reasoning, close distractors, an unusual presentation of a common topic), never obscure trivia.
- Multi-statement: each statement must be clearly true or clearly false on its own, with no "depends". Make the combinations plausible: every option mixes statements a half-prepared student might confuse. Vary which combination is correct.
- The explanation must agree with the marked answer and teach the point; never write an explanation that supports a different option.

BEFORE YOU REPLY, CHECK EVERY QUESTION
1. Is the marked answer really correct, and is every other option really wrong?
2. Could a strong student argue for a second answer? If yes, rewrite the question or remove it.
3. Is it a duplicate or near-duplicate of another question in this reply? If yes, replace it.
4. Is the JSON valid: straight double quotes, no trailing commas, no line breaks inside text values (use a space), no markdown inside values?

OUTPUT
Reply with JSON only: ONE JSON object with a "questions" list, in a single code block, in exactly this shape:
{
  "questions": [
    {
      "question": "Question text",
      "options": [
        "option 1",
        "option 2",
        "option 3",
        "option 4"
      ],
      "answer": "B",
      "label_style": "en",
      "marks": 1,
      "explanation": "Why the answer is right"
    },
    {
      "question": "Question text",
      "statements": [
        "first statement",
        "second statement",
        "third statement"
      ],
      "options": [
        "i ও ii",
        "i ও iii",
        "ii ও iii",
        "i, ii ও iii"
      ],
      "answer": "D",
      "label_style": "en",
      "marks": 1,
      "explanation": "Why the answer is right"
    }
  ]
}

QUALITY AND LIMITS (these rules stay in force for every reply, including after I say "continue"):
- Write exactly 20 questions in this reply, never more than 25 in any reply. Then STOP. Do not carry on past the limit even if you could.
- Quality beats quantity. Before you include a question, check it: the facts are correct, exactly one option is clearly best, the wrong options are plausible, the stem is clear, and it is not a repeat. If you cannot write a good question, write fewer and say why in the NOTE line. Never pad.
- Do not let quality fall in later batches: the last question must be as good as the first. Cover different sub-topics and angles, and never repeat or rephrase an earlier question.
- After the code block add one line: NOTE: Done. Write nothing more unless I ask.
Use only the fields shown in the shape above. No LaTeX: write maths in plain text or Unicode (x², √, ½, π, ×, ÷). If a question needs a diagram or picture and cannot be described in words, skip it and say so in a NOTE line after the code block.
Do not add any text inside the JSON. If you skipped or could not read something, add one line starting with NOTE: after the code block.
```
