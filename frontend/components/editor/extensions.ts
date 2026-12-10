import { Node, mergeAttributes } from "@tiptap/core";
import Image from "@tiptap/extension-image";
import { mathToHtml } from "@/components/common/QuestionHtml";

export type ImageAlign = "left" | "center" | "right";

export interface MathAttrs {
  latex: string;
  display: boolean;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    math: {
      /** Insert a formula at the cursor (or replace the selected one). */
      insertMath: (attrs: MathAttrs) => ReturnType;
    };
  }
}

/**
 * A formula written in LaTeX, drawn with KaTeX. Saved as <span data-type="math" data-latex="…">, which the
 * server keeps and the student screens draw the same way. Double-click a formula to change it.
 */
export const MathNode = Node.create<{ onEdit?: (attrs: MathAttrs, pos: number) => void }>({
  name: "math",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addOptions() {
    return { onEdit: undefined };
  },

  addAttributes() {
    return {
      latex: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-latex") ?? "",
        renderHTML: (a) => ({ "data-latex": a.latex }),
      },
      display: {
        default: false,
        parseHTML: (el) => el.getAttribute("data-display") === "true",
        renderHTML: (a) => ({ "data-display": a.display ? "true" : "false" }),
      },
    };
  },

  parseHTML() {
    return [{ tag: 'span[data-type="math"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes({ "data-type": "math" }, HTMLAttributes)];
  },

  renderText({ node }) {
    return node.attrs.display ? `$$${node.attrs.latex}$$` : `$${node.attrs.latex}$`;
  },

  addCommands() {
    return {
      insertMath:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs }),
    };
  },

  addNodeView() {
    return ({ node, getPos }) => {
      const dom = document.createElement("span");
      dom.setAttribute("data-type", "math");
      dom.contentEditable = "false";
      let current = node;
      const draw = () => {
        const { latex, display } = current.attrs as MathAttrs;
        dom.className = display ? "q-math-display" : "q-math-inline";
        dom.title = "Double-click to edit the formula";
        dom.innerHTML = mathToHtml(latex, display);
      };
      draw();
      dom.addEventListener("dblclick", (e) => {
        e.preventDefault();
        const pos = typeof getPos === "function" ? getPos() : undefined;
        if (pos !== undefined) this.options.onEdit?.(current.attrs as MathAttrs, pos);
      });
      return {
        dom,
        update: (updated) => {
          if (updated.type !== current.type) return false;
          current = updated;
          draw();
          return true;
        },
        ignoreMutation: () => true,
      };
    };
  },
});

/** The part of tiptap's ResizableNodeView we adjust (not in its public types). */
interface ResizeView {
  activeHandle: string | null;
  preserveAspectRatio: boolean;
  handleResize: (dx: number, dy: number) => void;
}

/**
 * Images with resize handles and an alignment (left / centre / right), saved as
 * <img src width height data-align>. Only images uploaded to our storage are kept by the server.
 * Corner handles resize the whole picture and keep its shape; the left / right handles change only
 * the width and the top / bottom handles only the height (like Word). Shift on a side handle keeps the shape.
 */
export const QuestionImageNode = Image.extend({
  addNodeView() {
    const parent = this.parent?.();
    if (!parent) return null;
    return (props) => {
      const view = parent(props) as unknown as ResizeView | null;
      if (view && typeof view.handleResize === "function") {
        const resize = view.handleResize.bind(view);
        view.handleResize = (dx, dy) => {
          view.preserveAspectRatio = !!view.activeHandle?.includes("-");
          resize(dx, dy);
        };
      }
      return view as unknown as ReturnType<typeof parent>;
    };
  },
  addAttributes() {
    return {
      ...this.parent?.(),
      align: {
        default: "center" as ImageAlign,
        parseHTML: (el: HTMLElement) => (el.getAttribute("data-align") as ImageAlign | null) ?? "center",
        renderHTML: (a: { align?: ImageAlign }) => ({ "data-align": a.align ?? "center" }),
      },
    };
  },
}).configure({
  inline: false,
  allowBase64: false,
  resize: { enabled: true, directions: ["top-left", "top-right", "bottom-left", "bottom-right", "left", "right", "top", "bottom"], minWidth: 48, minHeight: 32, alwaysPreserveAspectRatio: false },
});
