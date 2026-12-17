"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { optionLabel, romanLabel } from "@/lib/labels";
import { saveAnswerAction } from "@/app/student/exams/actions";

type Opt = { id: string; body: string };
type Q = { id: string; body: string; marks: number; selected: string | null; options: Opt[]; statements?: string[]; label_style?: string };

function fmt(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${h > 0 ? h + ":" : ""}${String(m).padStart(h > 0 ? 2 : 1, "0")}:${String(x).padStart(2, "0")}`;
}

export function ExamRunner({
  attemptId, examId, title, deadline, serverNow, questions, submitAction,
}: {
  attemptId: string; examId: string; title: string; deadline: string | null; serverNow: string; questions: Q[];
  submitAction: (formData: FormData) => void | Promise<void>;
}) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | null>>(() => Object.fromEntries(questions.map((q) => [q.id, q.selected])));
  const [unsaved, setUnsaved] = useState<Set<string>>(new Set());
  const [left, setLeft] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const skew = useRef(new Date(serverNow).getTime() - Date.now());
  const unsavedRef = useRef(unsaved);
  unsavedRef.current = unsaved;
  const answersRef = useRef(answers);
  answersRef.current = answers;

  const submitNow = useCallback(() => {
    if (submitting.current) return;
    submitting.current = true;
    formRef.current?.requestSubmit();
  }, []);

  // Countdown from the server-provided deadline, corrected for the device clock. Display only: the database enforces it.
  useEffect(() => {
    if (!deadline) return;
    const end = new Date(deadline).getTime();
    const tick = () => {
      const s = Math.max(0, Math.ceil((end - (Date.now() + skew.current)) / 1000));
      setLeft(s);
      if (s <= 0) submitNow();
    };
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [deadline, submitNow]);

  const send = useCallback(async (qid: string, oid: string | null) => {
    const res = await saveAnswerAction(attemptId, qid, oid).catch(() => "error" as const);
    if (res === "time_up") return submitNow();
    setUnsaved((u) => {
      const n = new Set(u);
      res === "ok" ? n.delete(qid) : n.add(qid);
      return n;
    });
  }, [attemptId, submitNow]);

  // Retry failed saves (weak mobile connections).
  useEffect(() => {
    const t = setInterval(() => {
      unsavedRef.current.forEach((qid) => void send(qid, answersRef.current[qid] ?? null));
    }, 4000);
    return () => clearInterval(t);
  }, [send]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (!submitting.current) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  const choose = (qid: string, oid: string) => {
    setAnswers((a) => ({ ...a, [qid]: oid }));
    void send(qid, oid);
  };

  const q = questions[i];
  const answered = questions.filter((x) => answers[x.id]).length;
  const urgent = left != null && left <= 60;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-14 z-20 -mx-3 mb-4 border-b border-line bg-bg/95 px-3 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0"><div className="truncate font-serif text-lg font-semibold">{title}</div><div className="text-xs text-muted">{answered} of {questions.length} answered</div></div>
          {left != null && (
            <div className={cn("flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-lg font-semibold tabular-nums", urgent ? "border-bad/50 bg-bad/10 text-bad" : "border-line")} role="timer" aria-label="Time left">
              <Clock size={16} aria-hidden />{fmt(left)}
            </div>
          )}
        </div>
        {unsaved.size > 0 && <div className="mt-2 flex items-center gap-2 text-xs text-warn" role="status"><WifiOff size={14} aria-hidden />Connection problem. Your last answer is held on this screen and will be saved automatically. Stay on this page.</div>}
      </div>

      <div className="card fade-in" key={q.id}>
        <div className="mb-1 flex items-center justify-between text-sm text-muted"><span>Question {i + 1} of {questions.length}</span><span>{q.marks} mark{q.marks === 1 ? "" : "s"}</span></div>
        <p className="whitespace-pre-wrap text-lg leading-relaxed">{q.body}</p>
        {q.statements && q.statements.length > 0 && (
          <ol className="mt-3 space-y-1.5 text-[16px] leading-relaxed">
            {q.statements.map((s, k) => <li key={k} className="flex gap-2"><span className="w-7 shrink-0 text-muted">{romanLabel(k)}.</span><span className="min-w-0 flex-1 whitespace-pre-wrap">{s}</span></li>)}
          </ol>
        )}
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Choose one answer</legend>
          {q.options.map((o, k) => {
            const on = answers[q.id] === o.id;
            return (
              <label key={o.id} className={cn("flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-[16px] transition-colors", on ? "border-brand bg-brand/10" : "border-line hover:bg-sunken")}>
                <input type="radio" name={`q-${q.id}`} className="sr-only" checked={on} onChange={() => choose(q.id, o.id)} />
                <span className={cn("grid h-7 w-7 shrink-0 place-items-center rounded-full border text-sm font-semibold", on ? "border-brand bg-brand text-brand-ink" : "border-line text-muted")}>{optionLabel(q.label_style, k)}</span>
                <span className="min-w-0 flex-1">{o.body}</span>
              </label>
            );
          })}
        </fieldset>
        {answers[q.id] && <button type="button" className="mt-3 text-sm text-muted underline" onClick={() => { setAnswers((a) => ({ ...a, [q.id]: null })); void send(q.id, null); }}>Clear my answer</button>}
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className="btn" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={16} /> Previous</button>
        {i < questions.length - 1
          ? <button type="button" className="btn btn-primary" onClick={() => setI(i + 1)}>Next <ChevronRight size={16} /></button>
          : <span className="text-sm text-muted">Last question</span>}
      </div>

      <nav aria-label="Question palette" className="card mt-6">
        <div className="mb-2 text-sm font-medium">Questions</div>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-10">
          {questions.map((x, k) => (
            <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`Question ${k + 1}${answers[x.id] ? ", answered" : ", not answered"}`} aria-current={k === i ? "true" : undefined}
              className={cn("grid h-10 place-items-center rounded-lg border text-sm font-medium", answers[x.id] ? "border-brand bg-brand/15" : "border-line", k === i && "ring-2 ring-brand")}>{k + 1}</button>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-xs text-muted"><span><span className="mr-1 inline-block h-3 w-3 rounded border border-brand bg-brand/15 align-middle" />Answered</span><span><span className="mr-1 inline-block h-3 w-3 rounded border border-line align-middle" />Not answered</span></div>
      </nav>

      <form ref={formRef} action={submitAction} className="mt-6">
        <input type="hidden" name="exam" value={examId} /><input type="hidden" name="attempt" value={attemptId} />
        <button type="button" className="btn btn-primary w-full sm:w-auto" onClick={() => {
          const missing = questions.length - answered;
          const msg = missing > 0 ? `You have ${missing} unanswered question${missing === 1 ? "" : "s"}. Submit anyway?` : "Submit your answers now?";
          if (window.confirm(msg)) submitNow();
        }}>Submit exam</button>
      </form>
    </div>
  );
}
