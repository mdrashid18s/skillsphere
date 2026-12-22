import { Extension, InputRule, Node, mergeAttributes, nodePasteRule, type AnyExtension } from "@tiptap/core";
import { TableKit } from "@tiptap/extension-table";
import { TextAlign } from "@tiptap/extension-text-align";
import { TextStyle } from "@tiptap/extension-text-style";
import StarterKit from "@tiptap/starter-kit";
import type { EmailFont } from "@/types/email";

/* What a text of an email can contain. The backend (RichText.php) keeps exactly these and drops the rest. */

/** "rgb(1, 2, 3)" or "#abc" → "#010203"; see-through or unknown → null. */
function toHex(color: string): string | null {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
  if (hex) return `#${hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex}`.toUpperCase();
  const rgb = color.match(/^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/);
  return rgb
    ? `#${rgb
        .slice(1)
        .map((n) => Number(n).toString(16).padStart(2, "0"))
        .join("")}`.toUpperCase()
    : null;
}

/** "18px" or Word's "13.5pt" → pixels. */
function toPixels(size: string): number | null {
  const m = size.match(/^([\d.]+)(px|pt)$/);
  const px = m ? Math.round(Number(m[1]) * (m[2] === "pt" ? 4 / 3 : 1)) : 0;
  return px >= 8 && px <= 72 ? px : null;
}

/** Font, size, text colour and highlight. */
const textLook = (fonts: EmailFont[]) =>
  Extension.create({
    name: "textLook",
    addGlobalAttributes() {
      const color = (key: "color" | "backgroundColor", css: string) => ({
        default: null,
        parseHTML: (el: HTMLElement) => toHex(el.style[key]),
        renderHTML: (a: Record<string, unknown>) => (a[key] ? { style: `${css}: ${String(a[key])}` } : {}),
      });
      return [
        {
          types: ["textStyle"],
          attributes: {
            fontFamily: {
              default: null,
              parseHTML: (el) => {
                const first = el.style.fontFamily.split(",")[0]?.replace(/["']/g, "").trim().toLowerCase();
                return fonts.find((f) => f.key !== "system" && f.key.toLowerCase() === first)?.key ?? null;
              },
              renderHTML: (a) => {
                const css = fonts.find((f) => f.key === a.fontFamily)?.css;
                return css ? { style: `font-family: ${css}` } : {};
              },
            },
            fontSize: {
              default: null,
              parseHTML: (el) => toPixels(el.style.fontSize),
              renderHTML: (a) => (a.fontSize ? { style: `font-size: ${String(a.fontSize)}px` } : {}),
            },
            color: color("color", "color"),
            backgroundColor: color("backgroundColor", "background-color"),
          },
        },
        {
          types: ["paragraph", "heading"],
          attributes: {
            lineHeight: {
              default: null,
              parseHTML: (el) => {
                const line = Number(el.style.lineHeight);
                return line >= 1 && line <= 3 ? line : null;
              },
              renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${String(a.lineHeight)}` } : {}),
            },
          },
        },
      ];
    },
  });

/** {name}, {course}…: one piece that can't be half deleted. The real value is put in when the email is sent. */
const field = (words: string[]) =>
  Node.create({
    name: "field",
    group: "inline",
    inline: true,
    atom: true,
    addAttributes: () => ({ word: { default: "", parseHTML: (el: HTMLElement) => el.dataset.field, renderHTML: (a: Record<string, unknown>) => ({ "data-field": a.word }) } }),
    parseHTML: () => [{ tag: "span[data-field]" }],
    renderHTML: ({ node, HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { class: "email-field", translate: "no" }), `{${String(node.attrs.word)}}`],
    renderText: ({ node }) => `{${String(node.attrs.word)}}`,
    // Typing or pasting {name} makes one too.
    addInputRules() {
      return [
        new InputRule({
          find: /\{(\w+)\}$/,
          handler: ({ range, match, chain }) => {
            if (words.includes(match[1]!)) chain().insertContentAt(range, { type: this.name, attrs: { word: match[1] } }).run();
          },
        }),
      ];
    },
    addPasteRules() {
      return [nodePasteRule({ find: new RegExp(`\\{(${words.join("|")})\\}`, "g"), type: this.type, getAttributes: (m) => ({ word: m[1] }) })];
    },
  });

/** An uploaded picture. Pull the corner to change its width. */
const image = Node.create({
  name: "image",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: () => ({
    file: { default: null, parseHTML: (el: HTMLElement) => Number(el.dataset.file) || null, renderHTML: (a: Record<string, unknown>) => ({ "data-file": a.file }) },
    width: { default: 100, parseHTML: (el: HTMLElement) => Number(el.dataset.width) || 100, renderHTML: (a: Record<string, unknown>) => ({ "data-width": a.width }) },
    align: { default: null, parseHTML: (el: HTMLElement) => el.dataset.align ?? null, renderHTML: (a: Record<string, unknown>) => (a.align ? { "data-align": a.align } : {}) },
    src: { default: null },
  }),
  parseHTML: () => [{ tag: "img[data-file]" }],
  renderHTML: ({ HTMLAttributes }) => ["img", HTMLAttributes],
  addNodeView() {
    return ({ node: first, editor, getPos }) => {
      let node = first;
      const dom = document.createElement("div");
      const frame = document.createElement("span");
      const img = document.createElement("img");
      const corner = document.createElement("span");
      dom.className = "email-image";
      frame.className = "email-image-frame";
      corner.className = "email-image-corner";
      img.alt = "";
      img.draggable = false;
      frame.append(img, corner);
      dom.append(frame);
      const draw = () => {
        img.src = String(node.attrs.src ?? "");
        frame.style.width = `${Number(node.attrs.width)}%`;
        dom.style.textAlign = String(node.attrs.align ?? "");
      };
      draw();
      corner.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        corner.setPointerCapture(e.pointerId);
        const left = frame.getBoundingClientRect().left;
        const full = dom.getBoundingClientRect().width;
        const centred = getComputedStyle(dom).textAlign === "center";
        const started = frame.getBoundingClientRect().width;
        let width = Number(node.attrs.width);
        const move = (ev: PointerEvent) => {
          // A centred picture grows on both sides.
          const wide = centred ? started + (ev.clientX - e.clientX) * 2 : ev.clientX - left;
          width = Math.max(10, Math.min(100, Math.round((wide / full) * 100)));
          frame.style.width = `${width}%`;
        };
        corner.addEventListener("pointermove", move);
        const stop = () => {
          corner.removeEventListener("pointermove", move);
          const pos = getPos();
          if (pos !== undefined) editor.chain().setNodeSelection(pos).updateAttributes("image", { width }).run();
        };
        corner.addEventListener("pointerup", stop, { once: true });
        corner.addEventListener("pointercancel", stop, { once: true });
      });
      return {
        dom,
        update: (next) => {
          if (next.type !== node.type) return false;
          node = next;
          draw();
          return true;
        },
        stopEvent: (e) => e.target === corner,
        ignoreMutation: () => true,
      };
    };
  },
});

/** `media: false` (an announcement): no pictures and no {placeholders}, as RichText::clean(…, media: false) keeps. */
export function emailExtensions(kind: "line" | "text", fonts: EmailFont[], words: string[], { media = true }: { media?: boolean } = {}): AnyExtension[] {
  const line = kind === "line";
  return [
    StarterKit.configure({
      blockquote: false,
      code: false,
      codeBlock: false,
      link: { openOnClick: false, defaultProtocol: "https", autolink: !line },
      heading: line ? false : { levels: [1, 2, 3] },
      ...(line && { document: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false, horizontalRule: false, hardBreak: false, trailingNode: false }),
    }),
    ...(line ? [Node.create({ name: "doc", topNode: true, content: "paragraph" })] : [...(media ? [image] : []), TableKit.configure({ table: { resizable: false } })]),
    TextStyle,
    textLook(fonts),
    TextAlign.configure({ types: line ? ["paragraph"] : ["paragraph", "heading"], alignments: ["left", "center", "right", "justify"], defaultAlignment: null }),
    ...(media ? [field(words)] : []),
  ];
}
