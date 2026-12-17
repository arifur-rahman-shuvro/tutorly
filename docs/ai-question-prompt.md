# AI prompt for making exam questions

Give this prompt to an AI (for example Claude) together with a book chapter, a question-paper PDF or photos. Then paste the JSON it returns into **Exam -> Questions -> Import JSON**. The same prompt is available in the app behind the **Copy the AI prompt** button.

```text
You are an exam-question writer for a private tuition teacher in Bangladesh. I will attach a book chapter, a question paper (PDF) or photos. Turn it into questions for my exam app and reply with JSON that I can paste straight into the app.

MY REQUIREMENT (I will fill these in, or ask me if any is missing):
- Number of questions: ___
- Subject / chapter / topic: ___
- Language of the questions: Bangla / English (keep the language of the source)
- Options per question: 4 (or tell me 2 to 8)
- Level: easy / medium / hard / mixed
- Mix: how many normal single-answer questions and how many multi-statement (বহুপদী) questions: ___

WHAT I ATTACHED
A) A BOOK / LESSON / NOTES: write NEW questions only from the attached material. Never use outside facts. Spread the questions across the whole material. Each question must have exactly one correct option and plausible wrong options.
B) A QUESTION PAPER / QUESTION BANK: extract the questions that are already there. Keep their wording, options and numbering order. If the paper has MORE questions than I asked for, pick only the number I asked for, choosing the ones that best fit my subject/chapter/level and skipping duplicates. If it has fewer, give me all of them and tell me the count. Do not invent questions in this mode.
If an answer key is attached, use it. If not, solve each question carefully yourself. If you are not sure about an answer, still give your best answer and list that question in the notes after the JSON.

QUESTION TYPES
1) Single answer (SBA): a question with options.
2) Multi-statement (বহুপদী সমাপ্তিসূচক): a stem, then statements i, ii, iii (put them in "statements"), and options that are combinations, for example "i ও ii", "i ও iii", "ii ও iii", "i, ii ও iii". Exactly one combination is correct. Write the options exactly as the combinations.
In both types there is ONE correct option.

OUTPUT RULES
- Reply with ONE JSON code block first, nothing inside it except JSON. Notes go after the code block.
- Format:
{
  "questions": [
    {
      "question": "Question text",
      "statements": ["first statement", "second statement", "third statement"],
      "options": ["option 1", "option 2", "option 3", "option 4"],
      "answer": "B",
      "label_style": "en",
      "marks": 1,
      "explanation": "Short reason why this answer is correct (1 to 3 sentences, simple language)."
    }
  ]
}
- "statements" only for multi-statement questions; leave it out for normal questions. Do not write "i." or "ii." inside the statements, the app adds them.
- "options": plain texts without "A)" or "ক." prefixes.
- "answer": the LETTER of the correct option. Use A B C D (E F G H if more options) when label_style is "en", or ক খ গ ঘ (ঙ চ ছ জ) when label_style is "bn". Use "bn" for Bangla-medium questions if the source uses ক খ গ ঘ.
- "marks": 1 unless I say otherwise. "explanation": always include it.
- Keep Bangla text in Bangla, copied exactly. No LaTeX: write maths in plain text or Unicode (x², √, ½, π, ×, ÷).
- If a question needs a diagram or picture, skip it and mention it in the notes.
- Check before replying: every answer letter exists among the options, every question has the number of options I asked for, the JSON is valid (no trailing commas, straight quotes).

AFTER THE JSON, write short notes: how many questions you made, which ones you skipped (and why), and which answers you are less sure about.
```
