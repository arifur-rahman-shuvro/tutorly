"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Flag, Send, WifiOff } from "lucide-react";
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
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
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
  const toggleFlag = (id: string) => setFlagged((f) => { const n = new Set(f); n.has(id) ? n.delete(id) : n.add(id); return n; });

  // Keyboard: A-E choose, arrows move, F flags. Ignored while typing or while the dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (confirm || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && (t as HTMLInputElement).type !== "radio") return;
      const cur = questions[i];
      if (e.key === "ArrowRight") setI((v) => Math.min(questions.length - 1, v + 1));
      else if (e.key === "ArrowLeft") setI((v) => Math.max(0, v - 1));
      else if (e.key.toLowerCase() === "f") toggleFlag(cur.id);
      else {
        const idx = "abcdefgh".indexOf(e.key.toLowerCase());
        if (e.key.length === 1 && idx >= 0 && idx < cur.options.length) choose(cur.id, cur.options[idx].id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, confirm, questions]);
  const answered = questions.filter((x) => answers[x.id]).length;
  const urgent = left != null && left <= 60;

  const missing = questions.length - answered;
  const pctDone = Math.round((answered / questions.length) * 100);

  return (
    <div className="mx-auto max-w-5xl">
      <div className="glass-strong sticky top-14 z-20 -mx-4 mb-5 rounded-b-2xl px-4 py-2.5 sm:-mx-6 sm:px-6 md:mx-0 md:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-base font-semibold sm:text-lg">{title}</div>
            <div className="text-xs text-muted">{answered} of {questions.length} answered{flagged.size ? ` · ${flagged.size} flagged` : ""}</div>
          </div>
          {left != null && (
            <div className={cn("flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-lg font-semibold tabular-nums", urgent ? "border-bad/50 bg-bad/10 text-bad" : "border-line bg-surface/60")} role="timer" aria-label="Time left">
              <Clock size={16} aria-hidden />{fmt(left)}
            </div>
          )}
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-label="Answered" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-brand transition-[width] duration-300" style={{ width: `${pctDone}%` }} />
        </div>
        {unsaved.size > 0 && <div className="mt-2 flex items-center gap-2 text-xs text-warn" role="status"><WifiOff size={14} aria-hidden />Connection problem. Your last answer is held on this screen and will be saved automatically. Stay on this page.</div>}
      </div>

      <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_16rem]">
        <div>
          <div className="card fade-in !p-5 sm:!p-7" key={q.id}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="badge badge-brand normal-case">Question {i + 1} of {questions.length}</span>
              <div className="flex items-center gap-2 text-sm text-muted">
                <span>{q.marks} mark{q.marks === 1 ? "" : "s"}</span>
                <button type="button" onClick={() => toggleFlag(q.id)} aria-pressed={flagged.has(q.id)} className={cn("btn btn-sm", flagged.has(q.id) && "border-warn/50 bg-warn/10 text-warn")}>
                  <Flag size={14} aria-hidden /> {flagged.has(q.id) ? "Flagged" : "Flag"}
                </button>
              </div>
            </div>
            <p className="whitespace-pre-wrap text-lg leading-relaxed sm:text-xl">{q.body}</p>
            {q.statements && q.statements.length > 0 && (
              <ol className="mt-3 space-y-1.5 text-[16px] leading-relaxed">
                {q.statements.map((s, k) => <li key={k} className="flex gap-2"><span className="w-7 shrink-0 text-muted">{romanLabel(k)}.</span><span className="min-w-0 flex-1 whitespace-pre-wrap">{s}</span></li>)}
              </ol>
            )}
            <fieldset className="mt-5 space-y-2.5">
              <legend className="sr-only">Choose one answer</legend>
              {q.options.map((o, k) => {
                const on = answers[q.id] === o.id;
                return (
                  <label key={o.id} className={cn("flex min-h-[54px] cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 text-[16px] transition duration-150 active:scale-[0.995]", on ? "border-brand bg-brand/10 shadow-soft ring-2 ring-brand/20" : "border-line bg-surface hover:border-brand/40 hover:bg-sunken")}>
                    <input type="radio" name={`q-${q.id}`} className="sr-only" checked={on} onChange={() => choose(q.id, o.id)} />
                    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-semibold transition-colors", on ? "border-brand bg-brand text-brand-ink" : "border-line text-muted")}>{optionLabel(q.label_style, k)}</span>
                    <span className="min-w-0 flex-1">{o.body}</span>
                  </label>
                );
              })}
            </fieldset>
            <div className="mt-3 flex items-center justify-between gap-2">
              {answers[q.id] ? <button type="button" className="text-sm text-muted underline" onClick={() => { setAnswers((a) => ({ ...a, [q.id]: null })); void send(q.id, null); }}>Clear my answer</button> : <span className="hidden text-xs text-muted sm:inline">Tip: press A–D to answer, ← → to move, F to flag</span>}
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2">
            <button type="button" className="btn" disabled={i === 0} onClick={() => setI(i - 1)}><ChevronLeft size={16} /> Previous</button>
            {i < questions.length - 1
              ? <button type="button" className="btn btn-primary" onClick={() => setI(i + 1)}>Next <ChevronRight size={16} /></button>
              : <button type="button" className="btn btn-primary" onClick={() => setConfirm(true)}><Send size={16} /> Finish</button>}
          </div>
        </div>

        <aside className="md:sticky md:top-40 md:self-start">
          <nav aria-label="Question palette" className="card">
            <div className="mb-2 text-sm font-semibold">Questions</div>
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 md:grid-cols-4">
              {questions.map((x, k) => (
                <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`Question ${k + 1}${answers[x.id] ? ", answered" : ", not answered"}${flagged.has(x.id) ? ", flagged" : ""}`} aria-current={k === i ? "true" : undefined}
                  className={cn("relative grid h-10 place-items-center rounded-xl border text-sm font-medium transition-colors", answers[x.id] ? "border-brand bg-brand/15" : "border-line hover:bg-sunken", k === i && "ring-2 ring-brand")}>
                  {k + 1}
                  {flagged.has(x.id) ? <Flag size={10} className="absolute right-1 top-1 text-warn" aria-hidden /> : null}
                </button>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><span><span className="mr-1 inline-block h-3 w-3 rounded border border-brand bg-brand/15 align-middle" />Answered</span><span><span className="mr-1 inline-block h-3 w-3 rounded border border-line align-middle" />Open</span><span><Flag size={10} className="mr-1 inline text-warn" aria-hidden />Flagged</span></div>
            <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => setConfirm(true)}><Send size={16} /> Submit exam</button>
          </nav>
        </aside>
      </div>

      <form ref={formRef} action={submitAction}>
        <input type="hidden" name="exam" value={examId} /><input type="hidden" name="attempt" value={attemptId} />
      </form>

      {confirm && (
        <div className="fixed inset-0 z-50 grid place-items-center p-4" role="alertdialog" aria-modal="true" aria-label="Submit exam">
          <button type="button" className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" aria-label="Cancel" onClick={() => setConfirm(false)} />
          <div className="pop-in glass-strong relative w-full max-w-sm rounded-3xl p-5 shadow-pop">
            <p className="text-lg font-semibold">Submit your exam?</p>
            <p className="mt-1 text-sm text-muted">
              {missing > 0 ? `${missing} question${missing === 1 ? " is" : "s are"} still unanswered.` : "All questions are answered."}
              {flagged.size > 0 ? ` ${flagged.size} flagged for review.` : ""} You cannot change answers after submitting.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setConfirm(false)}>Keep working</button>
              <button type="button" className="btn btn-primary" onClick={() => { setConfirm(false); submitNow(); }}>Submit now</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
