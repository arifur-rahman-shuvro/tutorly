/**
 * Question text can contain math and images, kept as plain text so nothing else (bank, JSON, export) has to change:
 *   $x^2 + y^2$      inline math (KaTeX)       $$ ... $$   display math       \$   a literal dollar sign
 *   ![alt](https://...)   an image (upload one from the Question bank page)
 */
export type Part = { t: "text"; v: string } | { t: "math"; v: string; display: boolean } | { t: "img"; src: string; alt: string };

const TOKEN = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|!\[[^\]\n]*\]\(https:\/\/[^\s)]+\))/g;

export function parseRich(input: string): Part[] {
  const safe = input.replace(/\\\$/g, "\u0000");
  const out: Part[] = [];
  const text = (v: string) => { if (v) out.push({ t: "text", v: v.replace(/\u0000/g, "$") }); };
  let last = 0;
  for (const m of safe.matchAll(TOKEN)) {
    text(safe.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("![")) {
      const mm = /^!\[([^\]]*)\]\((.+)\)$/.exec(tok)!;
      out.push({ t: "img", alt: mm[1], src: mm[2] });
    } else if (tok.startsWith("$$")) out.push({ t: "math", v: tok.slice(2, -2).trim().replace(/\u0000/g, "\\$"), display: true });
    else out.push({ t: "math", v: tok.slice(1, -1).trim().replace(/\u0000/g, "\\$"), display: false });
    last = (m.index ?? 0) + tok.length;
  }
  text(safe.slice(last));
  return out;
}
