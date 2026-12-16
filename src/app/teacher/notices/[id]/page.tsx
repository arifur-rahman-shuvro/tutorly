import Link from "next/link";
import { notFound } from "next/navigation";
import { requireTeacher } from "@/lib/auth";
import { Field, Flash, PageHeader } from "@/components/ui";
import { AssignPicker, ConfirmButton, SubmitButton } from "@/components/client";
import { pickerData, selectedTargets } from "@/lib/data";
import { toLocalInput } from "@/lib/time";
import type { PageProps } from "@/lib/utils";
import { deleteNotice, saveNotice } from "../actions";

export const metadata = { title: "Notice" };

export default async function NoticeForm({ params, searchParams }: PageProps<{ id: string }>) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const isNew = id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [picker, { data: n }] = await Promise.all([
    pickerData(supabase),
    isNew ? Promise.resolve({ data: null }) : supabase.from("notices").select("*").eq("id", id).maybeSingle(),
  ]);
  if (!isNew && !n) notFound();
  const selected = isNew ? [] : await selectedTargets(supabase, "notice_id", id);

  return (
    <>
      <div className="mb-2"><Link href="/teacher/notices" className="link text-sm">← Notices</Link></div>
      <PageHeader title={isNew ? "New notice" : "Edit notice"} />
      <Flash ok={sp.ok} err={sp.err} />
      <form action={saveNotice} className="card max-w-2xl space-y-4">
        {!isNew && <input type="hidden" name="id" value={id} />}
        <Field label="Title"><input name="title" defaultValue={n?.title} className="input" required maxLength={160} autoFocus={isNew} /></Field>
        <Field label="Message"><textarea name="body" defaultValue={n?.body ?? ""} className="input" rows={5} maxLength={4000} /></Field>
        <Field label="Link (optional)" hint="A Google Drive or website link students can open."><input name="link_url" defaultValue={n?.link_url ?? ""} className="input" inputMode="url" placeholder="https://" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Publish at (Bangladesh time)" hint="Leave empty to publish now. Students are notified immediately only for notices published now."><input name="publish_at" type="datetime-local" defaultValue={toLocalInput(n?.publish_at)} className="input" /></Field>
          <label className="flex min-h-[42px] items-center gap-2 self-end text-sm"><input type="checkbox" name="pinned" defaultChecked={n?.pinned} className="h-4 w-4 accent-[rgb(var(--brand))]" /> Pin to the top</label>
        </div>
        <AssignPicker groups={picker.groups} students={picker.students} selected={selected} dynamicAll />
        <div className="flex gap-2"><SubmitButton>{isNew ? "Post notice" : "Save"}</SubmitButton><Link href="/teacher/notices" className="btn">Cancel</Link></div>
      </form>
      {!isNew && (
        <form action={deleteNotice} className="mt-4"><input type="hidden" name="id" value={id} /><ConfirmButton message="Delete this notice?">Delete notice</ConfirmButton></form>
      )}
    </>
  );
}
