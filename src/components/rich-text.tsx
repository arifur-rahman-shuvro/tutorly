import katex from "katex";
import "katex/dist/katex.min.css";
import { parseRich } from "@/lib/rich-parts";

/** Renders question text with optional $math$ and ![image](https://…). Plain text stays plain (line breaks kept). */
export function RichText({ text, className }: { text: string; className?: string }) {
  const parts = parseRich(text);
  if (parts.length === 1 && parts[0].t === "text") return <span className={className} style={{ whiteSpace: "pre-wrap" }}>{parts[0].v}</span>;
  return (
    <span className={className} style={{ whiteSpace: "pre-wrap" }}>
      {parts.map((p, i) => {
        if (p.t === "text") return <span key={i}>{p.v}</span>;
        if (p.t === "img") return <img key={i} src={p.src} alt={p.alt || "Question figure"} loading="lazy" className="my-2 block max-h-72 max-w-full rounded-lg border border-line bg-white object-contain" />;
        let html: string;
        try { html = katex.renderToString(p.v, { displayMode: p.display, throwOnError: false, strict: "ignore", output: "html" }); }
        catch { return <span key={i}>{p.v}</span>; }
        return <span key={i} dangerouslySetInnerHTML={{ __html: html }} />;
      })}
    </span>
  );
}
