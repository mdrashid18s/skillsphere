/**
 * Answer options are shown two per row on phones only when every option is short plain text
 * (e.g. "a / an / some / many") or a picture with at most a short caption. Long answers and rich
 * content (tables, formulas) keep one per row so nothing gets squeezed.
 */
type OptionLike = { text?: string | null; html?: string | null; textHi?: string | null; imageUrl?: string | null };

const MAX_SHORT = 14;

function plainLength(o: OptionLike): number {
  const fromHtml = o.html ? o.html.replace(/<[^>]*>/g, "").replace(/&[a-z#0-9]+;/gi, " ").trim() : "";
  return Math.max((o.text ?? "").trim().length, fromHtml.length, (o.textHi ?? "").trim().length);
}

export function shortOptions(options: OptionLike[]): boolean {
  return (
    options.length > 0 &&
    options.every((o) => !(o.html && /<(table|math|svg|pre)\b/i.test(o.html)) && plainLength(o) <= MAX_SHORT)
  );
}
