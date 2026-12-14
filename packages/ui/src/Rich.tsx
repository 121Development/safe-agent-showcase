/**
 * Inline rich text for site copy: glossary references [[id]] or [[id|words]], **bold** and
 * [links](https://…). Content comes from the repository, never from visitors or the model; even
 * so, links are limited to https and relative paths, and nothing is rendered as raw HTML.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import terms from "../../../data/glossary/terms.json" with { type: "json" };
import type { GlossaryTerm } from "./content/types";
import type { Lang } from "./i18n";

export const GLOSSARY = terms as GlossaryTerm[];
const BY_ID = new Map(GLOSSARY.map((t) => [t.id, t]));
const MORE = { en: "Technical detail", sv: "Teknisk detalj" };
const ALL = { en: "All terms", sv: "Alla begrepp" };

/** A tappable term: shows the same one-line explanation wherever it appears, with the detail one tap deeper. */
export function Term({ id, lang, children }: { id: string; lang: Lang; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const pid = useId();
  const t = BY_ID.get(id);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!t) return <>{children}</>;
  const x = t[lang];
  return (
    <span className="term-wrap" ref={ref}>
      <button type="button" className="term" aria-expanded={open} aria-controls={pid} onClick={() => setOpen((v) => !v)}>
        {children ?? x.term}
      </button>
      {open && (
        <span className="term-pop" id={pid} role="note">
          <strong>{x.term}</strong> {x.short}
          <details>
            <summary>{MORE[lang]}</summary>
            {x.detail}
          </details>
          <a href={`/glossary?lang=${lang}#${t.id}`}>{ALL[lang]}</a>
        </span>
      )}
    </span>
  );
}

const TOKEN = /\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]|\*\*([^*]+)\*\*|\[([^\]]+)\]\(((?:https:\/\/|\/)[^)\s]+)\)/g;

export function Rich({ text, lang }: { text: string; lang: Lang }) {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(TOKEN)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<Term key={k++} id={m[1]} lang={lang}>{m[2] ?? BY_ID.get(m[1])?.[lang].term ?? m[1]}</Term>);
    else if (m[3]) out.push(<strong key={k++}>{m[3]}</strong>);
    else if (m[4]) out.push(<a key={k++} href={m[5]} {...(m[5]!.startsWith("https://") ? { rel: "noopener noreferrer" } : {})}>{m[4]}</a>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return <>{out}</>;
}

/** Plain text with the markup removed, for places that cannot hold buttons (titles, attributes). */
export function plain(text: string, lang: Lang): string {
  return text.replace(TOKEN, (_m, id, words, bold, label) => words ?? (id ? BY_ID.get(id)?.[lang].term ?? id : bold ?? label ?? ""));
}

/** A small Markdown subset for the content pages: # and ## headings, paragraphs, - and 1. lists, pipe tables. */
export function Markdown({ source, lang }: { source: string; lang: Lang }) {
  const blocks: ReactNode[] = [];
  const lines = source.replace(/\r/g, "").split("\n");
  let i = 0;
  let k = 0;
  const slug = (s: string) => plain(s, lang).toLowerCase().replace(/[^a-z0-9åäö]+/g, "-").replace(/^-|-$/g, "");
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1]!.length;
      const body = <Rich text={h[2]!} lang={lang} />;
      blocks.push(level === 1 ? <h1 key={k++}>{body}</h1> : level === 2 ? <h2 key={k++} id={slug(h[2]!)}>{body}</h2> : <h3 key={k++}>{body}</h3>);
      i++;
      continue;
    }
    if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i]!)) {
        // Split on pipes outside [[term|words]] references.
        const cells = lines[i]!.trim().replace(/^\||\|$/g, "").split(/\|(?![^[]*\]\])/).map((c) => c.trim());
        if (!cells.every((c) => /^:?-{3,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div className="table-wrap" key={k++}>
          <table>
            <thead><tr>{head?.map((c, j) => <th key={j}><Rich text={c} lang={lang} /></th>)}</tr></thead>
            <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, n) => <td key={n}><Rich text={c} lang={lang} /></td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*(-|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*(-|\d+\.)\s+/.test(lines[i]!)) { items.push(lines[i]!.replace(/^\s*(-|\d+\.)\s+/, "")); i++; }
      const lis = items.map((it, j) => <li key={j}><Rich text={it} lang={lang} /></li>);
      blocks.push(ordered ? <ol key={k++}>{lis}</ol> : <ul key={k++}>{lis}</ul>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,3}\s|\s*\||\s*(-|\d+\.)\s)/.test(lines[i]!)) { para.push(lines[i]!.trim()); i++; }
    blocks.push(<p key={k++}><Rich text={para.join(" ")} lang={lang} /></p>);
  }
  return <div className="prose">{blocks}</div>;
}
