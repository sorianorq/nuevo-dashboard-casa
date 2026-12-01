import { Fragment, type ReactNode } from "react";

/**
 * Markdown mínimo para las respuestas del asistente: párrafos, títulos,
 * listas, tablas, **negrita** y `código`. Se pinta con elementos de React
 * (nunca HTML del texto), así que no hay riesgo de inyectar marcado.
 */

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${keyBase}-${i++}`} className="font-semibold">{m[1]}</strong>);
    else out.push(<code key={`${keyBase}-${i++}`} className="rounded bg-muted px-1 text-[0.92em]">{m[2]}</code>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const isTableRow = (l: string) => /^\s*\|.*\|\s*$/.test(l);
const isSeparator = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
const numeric = (c: string) => /^[−\-+]?\s*[\d.,]+\s*(€|%)?$/.test(c);

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const key = `b${k++}`;
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push(<p key={key} className="font-bold">{inline(heading[2], key)}</p>);
      i++;
    } else if (isTableRow(line)) {
      const rows: string[] = [];
      while (i < lines.length && isTableRow(lines[i])) rows.push(lines[i++]);
      const [head, ...rest] = rows;
      const body = rest.filter((r) => !isSeparator(r)).map(cells);
      blocks.push(
        <div key={key} className="-mx-1 overflow-x-auto">
          <table className="w-full border-collapse text-[13px] tabular-nums">
            <thead>
              <tr className="border-b">
                {cells(head).map((c, j) => (
                  <th key={j} className="px-1.5 py-1 text-left font-semibold text-muted-foreground">{inline(c, `${key}h${j}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((r, ri) => (
                <tr key={ri} className="border-b last:border-0">
                  {r.map((c, j) => (
                    <td key={j} className={`px-1.5 py-1 align-top ${numeric(c) ? "text-right whitespace-nowrap" : ""}`}>
                      {inline(c, `${key}r${ri}c${j}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*•]|\d+[.)])\s+/, ""));
        i++;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={key} className={`space-y-0.5 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `${key}-${j}`)}</li>
          ))}
        </List>,
      );
    } else {
      const para: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !isTableRow(lines[i]) &&
        !/^(#{1,4})\s+/.test(lines[i]) &&
        !/^\s*([-*•]|\d+[.)])\s+/.test(lines[i])
      ) {
        para.push(lines[i++]);
      }
      blocks.push(
        <p key={key}>
          {para.map((p, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {inline(p, `${key}-${j}`)}
            </Fragment>
          ))}
        </p>,
      );
    }
  }
  return <div className="space-y-2 break-words">{blocks}</div>;
}
