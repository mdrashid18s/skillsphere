const MATH = /\$\$([\s\S]+?)\$\$|(?<!\\)\$((?:\\\$|[^$\n])+?)(?<!\\)\$/g;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** One line of plain text with $maths$ → HTML with maths nodes. */
function lineToHtml(line: string): string {
  let out = "";
  let last = 0;
  for (const m of line.matchAll(MATH)) {
    out += esc(line.slice(last, m.index).replace(/\\\$/g, "$"));
    const display = m[1] !== undefined;
    out += `<span data-type="math" data-latex="${esc(display ? m[1] : m[2])}" data-display="${display}"></span>`;
    last = (m.index ?? 0) + m[0].length;
  }
  return out + esc(line.slice(last).replace(/\\\$/g, "$"));
}

/**
 * A question written before the rich editor (plain text with $maths$ and a separate picture) as editor
 * HTML, so it opens with everything in place. Saving it moves the picture into the text.
 */
export function plainToHtml(text: string | null | undefined, imageUrl?: string | null): string {
  const paragraphs = (text ?? "")
    .trim()
    .split(/\n{2,}/)
    .filter((p) => p.trim())
    .map((p) => `<p>${p.split("\n").map(lineToHtml).join("<br>")}</p>`);
  if (imageUrl) paragraphs.push(`<img src="${esc(imageUrl)}" data-align="center">`);
  return paragraphs.join("");
}

/** Picture addresses in a piece of editor HTML. */
export function htmlImageSrcs(html: string): string[] {
  return Array.from(html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/gi), (m) => m[1]);
}

/** The words of editor HTML (formulas as $latex$, pictures left out), for checks and previews. */
export function htmlPlain(html: string): string {
  if (!html) return "";
  if (typeof DOMParser === "undefined") return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll('span[data-type="math"]').forEach((el) => el.replaceWith(doc.createTextNode(` $${el.getAttribute("data-latex") ?? ""}$ `)));
  return (doc.body.textContent ?? "").replace(/ /g, " ").replace(/\s+/g, " ").trim();
}
