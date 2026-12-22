import type { CSSProperties, ReactNode } from "react";
import type { RichDoc, RichNode } from "@/types/email";

/*
 * The formatted message of an announcement, drawn from its document (the editor's JSON) as plain React
 * elements: no HTML is put in the page, so nothing in it can run. The backend (RichText::clean) already
 * keeps only known parts; links and colours are checked again here.
 */

const LINK = /^(https?:\/\/|mailto:|tel:)[^\s<>"']+$/i;
const HEX = /^#[0-9a-f]{6}$/i;
const ALIGN = ["left", "center", "right", "justify"];
/** Heading 1–3 of the editor, at its sizes; the page already has its own title, so they are h2–h4 here. */
const HEADINGS = { 1: { tag: "h2", size: 26 }, 2: { tag: "h3", size: 21 }, 3: { tag: "h4", size: 18 } } as const;

/** The look of the text: the editor (AnnouncementForm) uses the same, so writing looks like reading. */
export const announcementTextVars = (size: number) =>
  ({ "--e-size": `${size}px`, "--e-gap": "12px", "--e-ink": "#353F52", "--e-strong": "#18202F", "--e-line": "#CFD5DF", "--e-box": "#F5F6F9", "--e-link": "#3E55C8", "--e-align": "left" }) as CSSProperties;

const num = (v: unknown) => (typeof v === "number" ? v : Number.NaN);

function blockStyle(attrs: Record<string, unknown> | undefined): CSSProperties | undefined {
  const align = ALIGN.includes(String(attrs?.textAlign)) ? (attrs!.textAlign as CSSProperties["textAlign"]) : undefined;
  const line = num(attrs?.lineHeight);
  const style: CSSProperties = { ...(align && { textAlign: align }), ...(line >= 1 && line <= 3 && { lineHeight: line }) };
  return Object.keys(style).length ? style : undefined;
}

function inline(nodes: RichNode[] | undefined): ReactNode[] {
  return (nodes ?? []).map((n, i) => {
    if (n.type === "hardBreak") return <br key={i} />;
    if (n.type !== "text" || !n.text) return null;
    let out: ReactNode = n.text;
    for (const mark of n.marks ?? []) {
      const a = mark.attrs ?? {};
      if (mark.type === "bold") out = <strong>{out}</strong>;
      else if (mark.type === "italic") out = <em>{out}</em>;
      else if (mark.type === "underline") out = <u>{out}</u>;
      else if (mark.type === "strike") out = <s>{out}</s>;
      else if (mark.type === "link" && typeof a.href === "string" && LINK.test(a.href))
        out = (
          <a href={a.href} target="_blank" rel="noopener noreferrer">
            {out}
          </a>
        );
      else if (mark.type === "textStyle") {
        const size = num(a.fontSize);
        const style: CSSProperties = {
          ...(size >= 8 && size <= 72 && { fontSize: size }),
          ...(typeof a.color === "string" && HEX.test(a.color) && { color: a.color }),
          ...(typeof a.backgroundColor === "string" && HEX.test(a.backgroundColor) && { backgroundColor: a.backgroundColor }),
        };
        if (Object.keys(style).length) out = <span style={style}>{out}</span>;
      }
    }
    return <span key={i}>{out}</span>;
  });
}

function blocks(nodes: RichNode[] | undefined): ReactNode[] {
  return (nodes ?? []).map((n, i) => {
    const content = n.content;
    switch (n.type) {
      case "paragraph": {
        const words = inline(content);
        return (
          <p key={i} style={blockStyle(n.attrs)}>
            {words.length ? words : <br />}
          </p>
        );
      }
      case "heading": {
        const { tag: Tag, size } = HEADINGS[(num(n.attrs?.level) as 1 | 2 | 3) || 2] ?? HEADINGS[2];
        return (
          <Tag key={i} style={{ fontSize: size, ...blockStyle(n.attrs) }}>
            {inline(content)}
          </Tag>
        );
      }
      case "bulletList":
        return <ul key={i}>{items(content)}</ul>;
      case "orderedList": {
        const start = num(n.attrs?.start);
        return (
          <ol key={i} start={start > 1 ? start : undefined}>
            {items(content)}
          </ol>
        );
      }
      case "table":
        return (
          <div key={i} className="overflow-x-auto">
            <table>
              <tbody>
                {(content ?? []).map((row, r) => (
                  <tr key={r}>
                    {(row.content ?? []).map((cell, c) => {
                      const Cell = cell.type === "tableHeader" ? "th" : "td";
                      const span = (k: string) => (num(cell.attrs?.[k]) > 1 ? num(cell.attrs?.[k]) : undefined);
                      return (
                        <Cell key={c} colSpan={span("colspan")} rowSpan={span("rowspan")}>
                          {blocks(cell.content)}
                        </Cell>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "horizontalRule":
        return <hr key={i} />;
      default:
        return null;
    }
  });
}

const items = (nodes: RichNode[] | undefined) => (nodes ?? []).filter((n) => n.type === "listItem").map((n, i) => <li key={i}>{blocks(n.content)}</li>);

/** Without the empty lines the editor keeps at the end to type in (the server drops them on save too). */
function withoutTrailingEmpty(nodes: RichNode[] | undefined): RichNode[] {
  const out = [...(nodes ?? [])];
  while (out.length && out[out.length - 1]!.type === "paragraph" && !out[out.length - 1]!.content?.length) out.pop();
  return out;
}

/** The message: its formatted `body`, or the plain `content` of an older announcement. */
export function AnnouncementText({ body, content, size = 15, className }: { body: RichDoc | null | undefined; content: string; size?: number; className?: string }) {
  const shown = withoutTrailingEmpty(body?.content);
  return (
    <div className={`email-doc rich-view ${className ?? ""}`.trim()} style={announcementTextVars(size)}>
      {shown.length ? blocks(shown) : <p className="whitespace-pre-line">{content}</p>}
    </div>
  );
}
