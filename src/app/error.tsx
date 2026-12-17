"use client";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">Something went wrong</h1>
      <p className="mt-2 text-sm text-muted">The page could not load. Please try again. If it keeps happening, tell your teacher.</p>
      <div className="mt-5 flex justify-center gap-2">
        <button className="btn btn-primary" onClick={() => reset()}>Try again</button>
        <a className="btn btn-ghost" href="/">Home</a>
      </div>
    </div>
  );
}
