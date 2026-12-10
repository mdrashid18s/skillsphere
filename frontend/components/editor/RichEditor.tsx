"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TextAlign from "@tiptap/extension-text-align";
import { FontSize, TextStyle } from "@tiptap/extension-text-style";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  RemoveFormatting,
  Sigma,
  Strikethrough,
  Subscript as SubIcon,
  Superscript as SupIcon,
  Table as TableIcon,
  Underline,
  Undo2,
} from "lucide-react";
import { IMAGE_TYPES } from "@/components/admin/ImageDrop";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { cn } from "@/utils/cn";
import { ImageDialog, LinkDialog, MathDialog } from "./EditorDialogs";
import { MathNode, QuestionImageNode, type ImageAlign, type MathAttrs } from "./extensions";

const FONT_SIZES = ["12px", "14px", "16px", "18px", "20px", "24px", "28px"];
const MAX_IMAGE_MB = 4;

type Dialog = { kind: "image"; replacing: boolean } | { kind: "math"; initial: MathAttrs | null; pos: number | null } | { kind: "link"; initial: string } | null;

/** The editor's HTML, or "" when nothing was written (no text, picture or formula). */
function htmlOf(editor: Editor): string {
  const html = editor.getHTML();
  return editor.getText().trim() || /<img\b|data-type="math"/.test(html) ? html : "";
}

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "grid h-8 w-8 shrink-0 place-items-center rounded-lg transition disabled:cursor-not-allowed disabled:opacity-35 [&_svg]:h-4 [&_svg]:w-4",
        active ? "bg-navy-900 text-white shadow-sm" : "text-navy-600 hover:bg-navy-100 hover:text-navy-900",
      )}
    >
      {children}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-navy-200" aria-hidden />;

function BarButton({ onClick, danger, active, children }: { onClick: () => void; danger?: boolean; active?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-semibold transition [&_svg]:h-3.5 [&_svg]:w-3.5",
        danger ? "text-danger-600 hover:bg-danger-50" : active ? "bg-royal-600 text-white" : "text-navy-700 hover:bg-white",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Rich text box for a question, an answer option or a solution (Tiptap). "full" has every tool
 * (headings, sizes, alignment, lists, tables, links); "compact" keeps the ones an option needs.
 * Both can add formulas and images. `value` is read when the editor opens: give it a new `key`
 * to start again with other content.
 */
export function RichEditor({
  value,
  onChange,
  label,
  imageTarget,
  placeholder,
  variant = "full",
  invalid,
  minHeight,
}: {
  value: string;
  onChange: (html: string) => void;
  /** Read out by screen readers, e.g. "Question". */
  label: string;
  /** Used in "Do you want to add an image to …?", e.g. "this question" or "option A". */
  imageTarget: string;
  placeholder?: string;
  variant?: "full" | "compact";
  invalid?: boolean;
  /** CSS length, e.g. "10rem". */
  minHeight?: string;
}) {
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const changed = useRef(onChange);
  changed.current = onChange;
  const editMath = useRef<(attrs: MathAttrs, pos: number) => void>(() => undefined);
  editMath.current = (attrs, pos) => setDialog({ kind: "math", initial: attrs, pos });
  const editorRef = useRef<Editor | null>(null);

  /** A picture pasted or dropped into the box: checked, uploaded, then placed at the cursor. */
  const uploadFile = async (file: File) => {
    if (!IMAGE_TYPES.split(",").includes(file.type)) return toast.error("Not an image", "Use a JPG, PNG, WebP or GIF image.");
    if (file.size > MAX_IMAGE_MB * 1024 * 1024) return toast.error("Image too large", `Use an image of ${MAX_IMAGE_MB} MB or smaller.`);
    try {
      const { url } = await adminService.uploadQuestionMedia(file);
      editorRef.current?.chain().focus().setImage({ src: url }).run();
    } catch (e) {
      toast.error("Couldn’t upload the image", e instanceof Error ? e.message : undefined);
    }
  };
  const upload = useRef(uploadFile);
  upload.current = uploadFile;

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        codeBlock: false,
        code: false,
        link: { openOnClick: false, autolink: true, defaultProtocol: "https", protocols: ["http", "https", "mailto"] },
      }),
      TextStyle,
      FontSize,
      Subscript,
      Superscript,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TableKit.configure({ table: { resizable: true } }),
      QuestionImageNode,
      MathNode.configure({ onEdit: (attrs, pos) => editMath.current(attrs, pos) }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the editor is built once
    [],
  );

  const editor = useEditor({
    extensions,
    content: value || "",
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { "aria-label": label, role: "textbox", "aria-multiline": "true", spellcheck: "true" },
      handlePaste: (_view, event) => {
        const file = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
        if (!file) return false;
        void upload.current(file);
        return true;
      },
      handleDrop: (_view, event) => {
        const file = Array.from((event as DragEvent).dataTransfer?.files ?? []).find((f) => f.type.startsWith("image/"));
        if (!file) return false;
        event.preventDefault();
        void upload.current(file);
        return true;
      },
    },
    onCreate: ({ editor: e }) => {
      editorRef.current = e;
    },
    onUpdate: ({ editor: e }) => changed.current(htmlOf(e)),
  });

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            underline: e.isActive("underline"),
            strike: e.isActive("strike"),
            sup: e.isActive("superscript"),
            sub: e.isActive("subscript"),
            block: e.isActive("heading", { level: 2 }) ? "h2" : e.isActive("heading", { level: 3 }) ? "h3" : "p",
            bullet: e.isActive("bulletList"),
            ordered: e.isActive("orderedList"),
            align: (["center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
            link: e.isActive("link"),
            image: e.isActive("image"),
            imageAlign: ((e.getAttributes("image").align as ImageAlign | undefined) ?? "center") as ImageAlign,
            table: e.isActive("table"),
            math: e.isActive("math"),
            fontSize: (e.getAttributes("textStyle").fontSize as string | undefined) ?? "",
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
          }
        : null,
  });

  const chain = () => editor!.chain().focus();
  const full = variant === "full";

  const openMath = () => {
    if (!editor) return;
    if (editor.isActive("math")) setDialog({ kind: "math", initial: editor.getAttributes("math") as MathAttrs, pos: editor.state.selection.from });
    else setDialog({ kind: "math", initial: null, pos: null });
  };
  const saveMath = (m: MathAttrs, pos: number | null) => {
    if (pos !== null) chain().setNodeSelection(pos).updateAttributes("math", m).run();
    else chain().insertMath(m).run();
  };
  const saveLink = (url: string | null) => {
    if (!url) return void chain().extendMarkRange("link").unsetLink().run();
    if (editor!.state.selection.empty && !editor!.isActive("link")) {
      return void chain()
        .insertContent({ type: "text", text: url.replace(/^mailto:/, ""), marks: [{ type: "link", attrs: { href: url } }] })
        .run();
    }
    chain().extendMarkRange("link").setLink({ href: url }).run();
  };

  return (
    <div
      className={cn(
        "q-editor overflow-hidden rounded-xl border bg-white transition focus-within:ring-4",
        invalid ? "border-danger-500/70 focus-within:ring-danger-50" : "border-navy-200 focus-within:border-primary-400 focus-within:ring-primary-100",
      )}
      style={minHeight ? ({ ["--q-editor-min" as string]: minHeight } as React.CSSProperties) : undefined}
    >
      {/* Toolbar */}
      <div role="toolbar" aria-label={`${label} formatting`} className="flex flex-wrap items-center gap-0.5 border-b border-navy-100 bg-navy-50/50 px-1.5 py-1">
        <ToolButton label="Undo (Ctrl+Z)" disabled={!s?.canUndo} onClick={() => chain().undo().run()}>
          <Undo2 />
        </ToolButton>
        <ToolButton label="Redo (Ctrl+Y)" disabled={!s?.canRedo} onClick={() => chain().redo().run()}>
          <Redo2 />
        </ToolButton>
        <Divider />
        {full && (
          <>
            <select
              aria-label="Text style"
              value={s?.block ?? "p"}
              onChange={(e) => {
                const v = e.target.value;
                if (v === "p") chain().setParagraph().run();
                else chain().toggleHeading({ level: v === "h2" ? 2 : 3 }).run();
              }}
              className="h-8 rounded-lg border border-transparent bg-transparent px-1.5 text-[13px] font-medium text-navy-700 hover:bg-navy-100 focus:border-navy-200 focus:outline-none"
            >
              <option value="p">Normal text</option>
              <option value="h2">Heading</option>
              <option value="h3">Subheading</option>
            </select>
            <select
              aria-label="Font size"
              value={s?.fontSize ?? ""}
              onChange={(e) => (e.target.value ? chain().setFontSize(e.target.value).run() : chain().unsetFontSize().run())}
              className="h-8 w-[74px] rounded-lg border border-transparent bg-transparent px-1.5 text-[13px] font-medium text-navy-700 hover:bg-navy-100 focus:border-navy-200 focus:outline-none"
            >
              <option value="">Size</option>
              {FONT_SIZES.map((f) => (
                <option key={f} value={f}>
                  {f.replace("px", "")}
                </option>
              ))}
            </select>
            <Divider />
          </>
        )}
        <ToolButton label="Bold (Ctrl+B)" active={s?.bold} onClick={() => chain().toggleBold().run()}>
          <Bold />
        </ToolButton>
        <ToolButton label="Italic (Ctrl+I)" active={s?.italic} onClick={() => chain().toggleItalic().run()}>
          <Italic />
        </ToolButton>
        <ToolButton label="Underline (Ctrl+U)" active={s?.underline} onClick={() => chain().toggleUnderline().run()}>
          <Underline />
        </ToolButton>
        <ToolButton label="Strikethrough" active={s?.strike} onClick={() => chain().toggleStrike().run()}>
          <Strikethrough />
        </ToolButton>
        <ToolButton label="Superscript (x²)" active={s?.sup} onClick={() => chain().toggleSuperscript().run()}>
          <SupIcon />
        </ToolButton>
        <ToolButton label="Subscript (H₂O)" active={s?.sub} onClick={() => chain().toggleSubscript().run()}>
          <SubIcon />
        </ToolButton>
        {full && (
          <>
            <Divider />
            <ToolButton label="Align left" active={s?.align === "left"} onClick={() => chain().setTextAlign("left").run()}>
              <AlignLeft />
            </ToolButton>
            <ToolButton label="Align centre" active={s?.align === "center"} onClick={() => chain().setTextAlign("center").run()}>
              <AlignCenter />
            </ToolButton>
            <ToolButton label="Align right" active={s?.align === "right"} onClick={() => chain().setTextAlign("right").run()}>
              <AlignRight />
            </ToolButton>
            <ToolButton label="Justify" active={s?.align === "justify"} onClick={() => chain().setTextAlign("justify").run()}>
              <AlignJustify />
            </ToolButton>
            <Divider />
            <ToolButton label="Bulleted list" active={s?.bullet} onClick={() => chain().toggleBulletList().run()}>
              <List />
            </ToolButton>
            <ToolButton label="Numbered list" active={s?.ordered} onClick={() => chain().toggleOrderedList().run()}>
              <ListOrdered />
            </ToolButton>
          </>
        )}
        <Divider />
        <ToolButton label="Formula (LaTeX)" active={s?.math} onClick={openMath}>
          <Sigma />
        </ToolButton>
        <ToolButton label="Image" onClick={() => setDialog({ kind: "image", replacing: false })}>
          <ImagePlus />
        </ToolButton>
        {full && (
          <>
            <ToolButton label="Table" active={s?.table} onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
              <TableIcon />
            </ToolButton>
            <ToolButton label="Link" active={s?.link} onClick={() => setDialog({ kind: "link", initial: (editor?.getAttributes("link").href as string | undefined) ?? "" })}>
              <Link2 />
            </ToolButton>
            <ToolButton label="Clear formatting" onClick={() => chain().unsetAllMarks().clearNodes().run()}>
              <RemoveFormatting />
            </ToolButton>
          </>
        )}
      </div>

      {/* What can be done with the selected image / table / formula */}
      {s?.image && (
        <div className="flex flex-wrap items-center gap-1 border-b border-royal-100 bg-royal-50/70 px-2 py-1">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-royal-700">Image</span>
          {(["left", "center", "right"] as const).map((a) => (
            <BarButton key={a} active={s.imageAlign === a} onClick={() => chain().updateAttributes("image", { align: a }).run()}>
              {a === "left" ? <AlignLeft /> : a === "center" ? <AlignCenter /> : <AlignRight />}
              {a === "center" ? "Centre" : a[0].toUpperCase() + a.slice(1)}
            </BarButton>
          ))}
          <span className="mx-1 hidden text-[11px] text-navy-500 sm:inline">Corner: resize · side: width / height only</span>
          <span className="ml-auto flex gap-1">
            <BarButton onClick={() => setDialog({ kind: "image", replacing: true })}>Replace</BarButton>
            <BarButton danger onClick={() => chain().deleteSelection().run()}>
              Delete
            </BarButton>
          </span>
        </div>
      )}
      {s?.table && !s.image && (
        <div className="flex flex-wrap items-center gap-1 border-b border-royal-100 bg-royal-50/70 px-2 py-1">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-royal-700">Table</span>
          <BarButton onClick={() => chain().addRowAfter().run()}>+ Row</BarButton>
          <BarButton onClick={() => chain().addColumnAfter().run()}>+ Column</BarButton>
          <BarButton onClick={() => chain().deleteRow().run()}>− Row</BarButton>
          <BarButton onClick={() => chain().deleteColumn().run()}>− Column</BarButton>
          <BarButton onClick={() => chain().toggleHeaderRow().run()}>Header row</BarButton>
          <span className="ml-auto">
            <BarButton danger onClick={() => chain().deleteTable().run()}>
              Delete table
            </BarButton>
          </span>
        </div>
      )}
      {s?.math && (
        <div className="flex flex-wrap items-center gap-1 border-b border-royal-100 bg-royal-50/70 px-2 py-1">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-royal-700">Formula</span>
          <BarButton onClick={openMath}>Edit</BarButton>
          <span className="ml-auto">
            <BarButton danger onClick={() => chain().deleteSelection().run()}>
              Remove
            </BarButton>
          </span>
        </div>
      )}

      <EditorContent editor={editor} />

      <ImageDialog
        open={dialog?.kind === "image"}
        target={imageTarget}
        replacing={dialog?.kind === "image" && dialog.replacing}
        onClose={() => setDialog(null)}
        onInsert={(url) => (dialog?.kind === "image" && dialog.replacing ? chain().updateAttributes("image", { src: url, height: null }).run() : chain().setImage({ src: url }).run())}
      />
      <MathDialog
        open={dialog?.kind === "math"}
        initial={dialog?.kind === "math" ? dialog.initial : null}
        onClose={() => setDialog(null)}
        onSave={(m) => saveMath(m, dialog?.kind === "math" ? dialog.pos : null)}
      />
      <LinkDialog open={dialog?.kind === "link"} initial={dialog?.kind === "link" ? dialog.initial : ""} onClose={() => setDialog(null)} onSave={saveLink} />
    </div>
  );
}
