// Result helpers for the teacher's reports. Mirrors the SQL leaderboard rules:
// one counted attempt per student ("first" = earliest start, "best" = highest score, then fastest),
// ranked by score (high first) then time (low first); equal score and time share a rank.

export type AttemptLike = { student_id: string; started_at: string; score: number | string | null; time_taken_s: number | null };

export function pickCounted<T extends AttemptLike>(attempts: T[], policy: "first" | "best"): Map<string, T> {
  const out = new Map<string, T>();
  for (const a of attempts) {
    const cur = out.get(a.student_id);
    if (!cur) { out.set(a.student_id, a); continue; }
    if (policy === "first") {
      if (new Date(a.started_at).getTime() < new Date(cur.started_at).getTime()) out.set(a.student_id, a);
    } else {
      const better = Number(a.score) > Number(cur.score) || (Number(a.score) === Number(cur.score) && (a.time_taken_s ?? Infinity) < (cur.time_taken_s ?? Infinity));
      if (better) out.set(a.student_id, a);
    }
  }
  return out;
}

export function rankRows<T extends { score: number | string | null; time_taken_s: number | null }>(rows: T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((a, b) => Number(b.score) - Number(a.score) || (a.time_taken_s ?? Infinity) - (b.time_taken_s ?? Infinity));
  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (!prev || Number(prev.score) !== Number(r.score) || prev.time_taken_s !== r.time_taken_s) rank = i + 1;
    return { ...r, rank } as T & { rank: number };
  });
}

export function summarize(scores: number[]) {
  if (!scores.length) return { highest: null, lowest: null, average: null };
  return {
    highest: Math.max(...scores),
    lowest: Math.min(...scores),
    average: scores.reduce((a, b) => a + b, 0) / scores.length,
  };
}
