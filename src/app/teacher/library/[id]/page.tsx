import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Field, Flash, PageHeader } from "@/components/ui";
import { AssignPicker, ConfirmButton, SubmitButton } from "@/components/client";
import { pickerData, selectedTargets } from "@/lib/data";
import type { PageProps } from "@/lib/utils";
import { deleteResource, saveResource } from "../actions";

export const metadata = { title: "Resource" };

export default async function ResourceForm({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [picker, { data: r }, { data: subj }] = await Promise.all([
    pickerData(supabase),
    isNew ? Promise.resolve({ data: null }) : supabase.from("resources").select("*").eq("id", id).maybeSingle(),
    supabase.from("resources").select("subject, topic"),
  ]);
  if (!isNew && !r) notFound();
  const selected = isNew ? [] : await selectedTargets(supabase, "resource_id", id);
  const subjects = [...new Set((subj ?? []).map((x) => x.subject).filter(Boolean))];
  const topics = [...new Set((subj ?? []).map((x) => x.topic).filter(Boolean))];

  return (
    <>
      <div className="mb-2"><Link href="/teacher/library" className="link text-sm">← Library</Link></div>
      <PageHeader title={isNew ? "Add resource" : "Edit resource"} />
      <Flash ok={sp.ok} err={sp.err} />
      <form action={saveResource} className="card max-w-2xl space-y-4">
        {!isNew && <input type="hidden" name="id" value={id} />}
        <Field label="Title"><input name="title" defaultValue={r?.title} className="input" required maxLength={160} autoFocus={isNew} /></Field>
        <Field label="Google Drive link" hint="In Drive: Share, then copy the link. Use “Anyone with the link: Viewer” for a class, or share with named emails for private files.">
          <input name="drive_url" defaultValue={r?.drive_url} className="input" required inputMode="url" placeholder="https://drive.google.com/file/d/..." />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Type">
            <select name="kind" defaultValue={r?.kind ?? "pdf"} className="input"><option value="pdf">PDF</option><option value="document">Document</option><option value="video">Video</option><option value="other">Other</option></select>
          </Field>
          <Field label="Subject"><input name="subject" defaultValue={r?.subject ?? ""} list="subjects" className="input" maxLength={80} /></Field>
          <Field label="Chapter / topic"><input name="topic" defaultValue={r?.topic ?? ""} list="topics" className="input" maxLength={120} /></Field>
        </div>
        <datalist id="subjects">{subjects.map((s) => <option key={s as string} value={s as string} />)}</datalist>
        <datalist id="topics">{topics.map((s) => <option key={s as string} value={s as string} />)}</datalist>
        <Field label="Description (optional)"><textarea name="description" defaultValue={r?.description ?? ""} className="input" maxLength={1000} /></Field>
        <AssignPicker groups={picker.groups} students={picker.students} selected={selected} dynamicAll />
        <div className="flex flex-wrap gap-2">
          <SubmitButton>{isNew ? "Add resource" : "Save changes"}</SubmitButton>
          <Link href="/teacher/library" className="btn">Cancel</Link>
        </div>
      </form>
      {!isNew && (
        <form action={deleteResource} className="mt-4 max-w-2xl">
          <input type="hidden" name="id" value={id} />
          <ConfirmButton message="Remove this resource from Tutorly? The file in Google Drive is not touched.">Remove resource</ConfirmButton>
        </form>
      )}
    </>
  );
}
