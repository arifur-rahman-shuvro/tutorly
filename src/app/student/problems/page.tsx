import Link from "next/link";
import { Plus } from "lucide-react";
import { requireStudent } from "@/lib/auth";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";
import { timeAgo } from "@/lib/time";

export const metadata = { title: "Problem Box" };

export default async function StudentProblems() {
  const { supabase } = await requireStudent();
  const { data } = await supabase.from("problems").select("id, subject, body, status, created_at").order("created_at", { ascending: false }).limit(200);
  const rows = data ?? [];
  return (
    <>
      <PageHeader title="Problem Box" subtitle="Stuck on something? Ask your teacher." actions={<Link href="/student/problems/new" className="btn btn-primary"><Plus size={16} /> Ask a question</Link>} />
      {rows.length === 0 ? <Empty title="No questions yet" hint="Send a doubt with a photo of the problem." action={<Link href="/student/problems/new" className="btn btn-primary">Ask a question</Link>} /> : (
        <ul className="card-flat divide-y divide-line">
          {rows.map((p) => (
            <li key={p.id}><Link href={`/student/problems/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-sunken">
              <div className="min-w-0 flex-1"><div className="truncate font-medium">{p.subject ? `${p.subject}: ` : ""}{p.body}</div><div className="text-xs text-muted">{timeAgo(p.created_at)}</div></div>
              <StatusBadge status={p.status} />
            </Link></li>
          ))}
        </ul>
      )}
    </>
  );
}
