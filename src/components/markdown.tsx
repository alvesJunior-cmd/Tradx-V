import { Fragment, type ReactNode } from "react";

// Markdown mínimo e seguro (sem HTML): parágrafos, listas, **negrito**, _itálico_ e `código`.
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|_[^_]+_|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={i++} className="font-semibold text-n-950">{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={i++} className="rounded bg-white/10 px-1 text-[0.9em]">{t.slice(1, -1)}</code>);
    else out.push(<em key={i++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {blocks.map((b, bi) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-*•]|\d+[.)])\s+/.test(l))) {
          const ordered = /^\s*\d/.test(lines[0]);
          const items = lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ""))}</li>);
          return ordered ? (
            <ol key={bi} className="list-decimal space-y-1 pl-5">{items}</ol>
          ) : (
            <ul key={bi} className="list-disc space-y-1 pl-5 marker:text-n-500">{items}</ul>
          );
        }
        if (/^#{1,4}\s/.test(lines[0]))
          return <p key={bi} className="font-semibold text-n-950">{inline(lines[0].replace(/^#+\s/, ""))}{lines.slice(1).map((l, li) => <Fragment key={li}><br />{inline(l)}</Fragment>)}</p>;
        return (
          <p key={bi}>
            {lines.map((l, li) => (
              <Fragment key={li}>
                {li > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}
