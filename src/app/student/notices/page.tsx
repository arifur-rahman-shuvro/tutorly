import { ExternalLink, Pin } from "lucide-react";
import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader } from "@/components/ui";
import { fmtDateTime } from "@/lib/time";

export const metadata = { title: "Notices" };

export default async function StudentNotices() {
  const { supabase } = await requireStudent();
  const { data } = await supabase.from("notices").select("*").order("pinned", { ascending: false }).order("publish_at", { ascending: false }).limit(100);
  return (
    <>
      <PageHeader title="Notices" />
      {(data ?? []).length === 0 ? <Empty title="No notices" hint="Announcements from your teacher will show here." /> : (
        <div className="space-y-3">
          {(data ?? []).map((n) => (
            <article key={n.id} className="card">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-lg font-semibold">{n.title}</h2>
                {n.pinned ? <span className="badge badge-brand shrink-0"><Pin size={12} className="mr-1" aria-hidden /> Pinned</span> : null}
              </div>
              <div className="mt-0.5 text-xs text-muted">{fmtDateTime(n.publish_at)}</div>
              {n.body ? <p className="mt-3 whitespace-pre-wrap text-[15px] leading-relaxed">{n.body}</p> : null}
              {n.link_url ? <a href={n.link_url} target="_blank" rel="noopener noreferrer" className="btn btn-sm mt-3"><ExternalLink size={14} /> Open link</a> : null}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
