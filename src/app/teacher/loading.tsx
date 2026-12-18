import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="space-y-5 py-2" role="status" aria-label="Loading">
      <Skeleton className="h-28 rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
      </div>
      <Skeleton className="h-40 rounded-2xl" />
      <Skeleton className="h-40 rounded-2xl" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
