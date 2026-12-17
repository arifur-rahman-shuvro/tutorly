import { Field } from "@/components/ui";
import { AssignPicker, SubmitButton } from "@/components/client";
import { toLocalInput } from "@/lib/time";
import { saveHomework } from "@/app/teacher/homework/actions";
import type { Row } from "@/lib/auth";

export function HomeworkForm({ hw, picker, selected }: { hw?: Row | null; picker: { groups: any[]; students: any[] }; selected: string[] }) {
  return (
    <form action={saveHomework} className="card max-w-2xl space-y-4">
      {hw && <input type="hidden" name="id" value={hw.id} />}
      <Field label="Title"><input name="title" defaultValue={hw?.title} className="input" required maxLength={160} /></Field>
      <Field label="Instructions"><textarea name="description" defaultValue={hw?.description ?? ""} className="input" rows={4} maxLength={4000} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject"><input name="subject" defaultValue={hw?.subject ?? ""} className="input" maxLength={80} /></Field>
        <Field label="Chapter / topic"><input name="topic" defaultValue={hw?.topic ?? ""} className="input" maxLength={120} /></Field>
      </div>
      <Field label="Reference link (optional)" hint="A Google Drive file or any web page students should read."><input name="reference_url" defaultValue={hw?.reference_url ?? ""} className="input" inputMode="url" placeholder="https://" /></Field>
      <Field label="Deadline (Bangladesh time, optional)"><input name="deadline" type="datetime-local" defaultValue={toLocalInput(hw?.deadline)} className="input" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Total marks (optional)"><input name="max_marks" type="number" min={1} max={1000} step="0.5" defaultValue={hw?.max_marks ?? ""} className="input" /></Field>
      </div>
      <Field label="Grading rubric (optional)" hint="One criterion per line as: Name | marks. Example: Method | 6. When used, total marks is the sum.">
        <textarea name="rubric" rows={3} className="input font-mono text-sm" maxLength={1000} defaultValue={((hw?.rubric ?? []) as any[]).map((r) => `${r.criterion} | ${r.max}`).join("\n")} placeholder={"Method | 6\nFinal answer | 4"} />
      </Field>
      <div className="space-y-1">
        <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="allow_late" defaultChecked={hw?.allow_late} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Accept late submissions (they are marked late)</label>
        <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="allow_images" defaultChecked={hw?.allow_images} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Students may attach a photo of their work</label>
        <label className="flex min-h-[36px] items-center gap-2 text-sm"><input type="checkbox" name="allow_resubmit" defaultChecked={hw?.allow_resubmit} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Allow resubmission (before the deadline)</label>
      </div>
      <AssignPicker groups={picker.groups} students={picker.students} selected={selected} dynamicAll={false} />
      <SubmitButton>{hw ? "Save homework" : "Assign homework"}</SubmitButton>
    </form>
  );
}
