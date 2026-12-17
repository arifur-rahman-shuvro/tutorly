export type OutlineChapter = { title: string; topics: string[] };

/**
 * Pasted syllabus outline -> chapters with topics.
 * A plain line starts a chapter; lines starting with "-", "*", "•" or indented belong to the current chapter.
 * Topics before any chapter go into a chapter called "General".
 */
export function parseOutline(text: string): OutlineChapter[] {
  const out: OutlineChapter[] = [];
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    if (!raw.trim()) continue;
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(raw);
    const indented = /^\s{2,}\S/.test(raw) || /^\t/.test(raw);
    if (bullet || indented) {
      const t = (bullet ? bullet[1] : raw).trim();
      if (!t) continue;
      if (!out.length) out.push({ title: "General", topics: [] });
      out[out.length - 1].topics.push(t);
    } else {
      out.push({ title: raw.trim().replace(/^\d+[.)]\s+/, ""), topics: [] });
    }
  }
  return out;
}
