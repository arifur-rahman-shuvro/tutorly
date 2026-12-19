import Link from "next/link";
import { Pin, Plus } from "lucide-react";
import { requireTeacher } from "@/lib/auth";
import { Empty, Flash, PageHeader } from "@/components/ui";
import { waLink } from "@/lib/whatsapp";
import { MessageCircle } from "lucide-react";
import { targetSummaries } from "@/lib/data";
import { fmtDateTime } from "@/lib/time";
import type { Search } from "@/lib/utils";
import { togglePin } from "./actions";

export const metadata = { title: "Notices" };

export default async function NoticesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const { supabase } = await requireTeacher();
  const { data } = await supabase.from("notices").select("*").order("pinned", { ascending: false }).order("publish_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  const summaries = await targetSummaries(supabase, "notice_id", rows.map((r) => r.id));
  const now = Date.now();
  return (
    <>
      <PageHeader title="Notices" subtitle="Announcements for everyone, a group, or one student."
        actions={<Link href="/teacher/notices/new" className="btn btn-primary"><Plus size={16} /> New notice</Link>} />
      <Flash ok={sp.ok} err={sp.err} />
      {rows.length === 0 ? <Empty title="No notices yet" hint="Post a holiday, a schedule change or a reminder." action={<Link href="/teacher/notices/new" className="btn btn-primary">New notice</Link>} /> : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((n) => (
            <li key={n.id} className="flex items-center gap-3 px-4 py-3">
              <form action={togglePin}>
                <input type="hidden" name="id" value={n.id} /><input type="hidden" name="pin" value={n.pinned ? "0" : "1"} />
                <button className={`btn btn-ghost btn-sm ${n.pinned ? "text-brand" : "text-muted"}`} aria-label={n.pinned ? "Unpin notice" : "Pin notice"} aria-pressed={n.pinned}><Pin size={16} fill={n.pinned ? "currentColor" : "none"} /></button>
              </form>
              <Link href={`/teacher/notices/${n.id}`} className="min-w-0 flex-1 hover:underline">
                <div className="truncate font-medium">{n.title}</div>
                <div className="truncate text-sm text-muted">{summaries[n.id]} · {new Date(n.publish_at).getTime() > now ? `scheduled ${fmtDateTime(n.publish_at)}` : fmtDateTime(n.publish_at)}</div>
              </Link>
              <a className="btn btn-ghost btn-sm text-muted" target="_blank" rel="noopener noreferrer" aria-label={`Share “${n.title}” on WhatsApp`} href={waLink(`${n.title}\n\n${n.body ?? ""}`.trim())}><MessageCircle size={16} aria-hidden /></a>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
