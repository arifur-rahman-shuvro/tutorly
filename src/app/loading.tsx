export default function Loading() {
  return (
    <div className="space-y-3 py-6" role="status" aria-label="Loading">
      <div className="h-7 w-48 animate-pulse rounded-lg bg-black/10 dark:bg-white/10" />
      <div className="h-24 animate-pulse rounded-2xl bg-black/5 dark:bg-white/5" />
      <div className="h-24 animate-pulse rounded-2xl bg-black/5 dark:bg-white/5" />
    </div>
  );
}
