"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Braces,
  ChevronDown,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Redo2,
  RemoveFormatting,
  SeparatorHorizontal,
  Strikethrough,
  Table2,
  Trash2,
  Underline,
  Undo2,
  UnfoldVertical,
} from "lucide-react";
import { Button } from "@/components/common/Button";
import { inputClass } from "@/components/common/Input";
import { SelectMenu } from "@/components/common/SelectMenu";
import { cn } from "@/utils/cn";
import { cleanLink } from "@/utils/emailForm";
import type { EmailFont, EmailInfo } from "@/types/email";

const SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 42, 48, 60, 72];
const LINES = [1, 1.15, 1.5, 2, 2.5];
const COLORS = ["#000000", "#18202F", "#465165", "#8A94A6", "#CFD5DF", "#FFFFFF", "#B91C1C", "#DC2626", "#C2410C", "#D97706", "#CA8A04", "#4D7C0F", "#047857", "#0F766E", "#0369A1", "#2B62C4", "#3E55C8", "#1C2541", "#6B4FC8", "#A21CAF", "#BE185D", "#FEF3C7", "#D1FAE5", "#DCEAFD"];
const ALIGN = [
  { key: "left", label: "Left", icon: AlignLeft },
  { key: "center", label: "Centre", icon: AlignCenter },
  { key: "right", label: "Right", icon: AlignRight },
  { key: "justify", label: "Both sides", icon: AlignJustify },
] as const;
/** Not taking the focus keeps the selected text selected. */
const keep = (e: React.MouseEvent) => e.preventDefault();

const box = "grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-navy-700 transition-colors hover:bg-navy-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500/60 disabled:pointer-events-none disabled:opacity-35 [&_svg]:h-[17px] [&_svg]:w-[17px]";

function Tool({ label, on, disabled, onClick, children }: { label: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={on} disabled={disabled} onMouseDown={keep} onClick={onClick} className={cn(box, on && "bg-navy-900 text-white hover:bg-navy-800")}>
      {children}
    </button>
  );
}

/** A button with a small window under it, above everything else on the page. */
function Pop({ label, icon, width, disabled, on, children }: { label: string; icon: ReactNode; width: number; disabled?: boolean; on?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !button.current?.contains(t)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      close();
      button.current?.focus();
    };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);
  // Under its button, also while the page moves, and always completely on the screen.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const p = panel.current;
      const r = button.current?.getBoundingClientRect();
      if (!p || !r) return;
      p.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - width - 8))}px`;
      p.style.top = `${Math.max(8, Math.min(r.bottom + 6, window.innerHeight - p.offsetHeight - 8))}px`;
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, width]);
  return (
    <>
      <button
        ref={button}
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        disabled={disabled}
        onMouseDown={keep}
        onClick={() => setOpen(!open)}
        className={cn(box, "flex items-center gap-0.5", (on || open) && "bg-navy-100")}
      >
        {icon}
        <ChevronDown className="!h-3 !w-3 text-navy-400" aria-hidden />
      </button>
      {open &&
        createPortal(
          <div ref={panel} role="group" aria-label={label} style={{ width }} className="fixed z-[95] rounded-xl border border-navy-100 bg-white p-2.5 shadow-soft">
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}

function Colors({ value, none, onPick }: { value: string | null; none: string; onPick: (color: string | null) => void }) {
  return (
    <>
      <div className="grid grid-cols-6 gap-1.5">
        {COLORS.map((c) => (
          <button key={c} type="button" title={c} aria-label={c} aria-pressed={value === c} onMouseDown={keep} onClick={() => onPick(c)} style={{ backgroundColor: c }} className={cn("h-7 rounded-md ring-1 ring-inset ring-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500", value === c && "outline outline-2 outline-offset-1 outline-navy-900")} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-[13px] text-navy-700">
        <label className="flex cursor-pointer items-center gap-1.5 font-medium">
          <input type="color" value={value ?? "#3E55C8"} onChange={(e) => onPick(e.target.value.toUpperCase())} className="h-7 w-8 cursor-pointer rounded border border-navy-200 bg-white p-0.5" />
          More colours
        </label>
        <button type="button" onMouseDown={keep} onClick={() => onPick(null)} className="rounded-lg px-2 py-1 font-medium hover:bg-navy-50">
          {none}
        </button>
      </div>
    </>
  );
}

const focusNow = (el: HTMLInputElement | null) => el?.focus({ preventScroll: true });

function LinkBox({ editor, close }: { editor: Editor; close: () => void }) {
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";
  const [url, setUrl] = useState(current);
  const [wrong, setWrong] = useState(false);
  const apply = () => {
    const href = cleanLink(url);
    if (!href) return setWrong(true);
    const chain = editor.chain().focus();
    if (editor.state.selection.empty && !current) chain.insertContent([{ type: "text", text: url.trim(), marks: [{ type: "link", attrs: { href } }] }, { type: "text", text: " " }]).run();
    else chain.extendMarkRange("link").setLink({ href }).run();
    close();
  };
  return (
    <div>
      <label htmlFor="email-link" className="mb-1.5 block text-[13px] font-medium text-navy-700">
        Link to
      </label>
      <input
        id="email-link"
        ref={focusNow}
        value={url}
        maxLength={500}
        placeholder="https://example.com"
        aria-invalid={wrong || undefined}
        onChange={(e) => {
          setUrl(e.target.value);
          setWrong(false);
        }}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault(); // it is inside the form of the page
          apply();
        }}
        className={cn(inputClass, "h-9 text-sm", wrong ? "border-danger-500/70" : "border-navy-200")}
      />
      {wrong && <p className="mt-1 text-xs text-danger-600">Enter a web address or an email address.</p>}
      <div className="mt-2 flex justify-end gap-2">
        {current && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              editor.chain().focus().extendMarkRange("link").unsetLink().run();
              close();
            }}
          >
            Remove link
          </Button>
        )}
        <Button size="sm" onClick={apply}>
          {current ? "Change" : "Add link"}
        </Button>
      </div>
    </div>
  );
}

function TableBox({ editor, inTable, close }: { editor: Editor; inTable: boolean; close: () => void }) {
  const [size, setSize] = useState({ rows: 0, cols: 0 });
  if (inTable) {
    const items: [string, () => void][] = [
      ["Add a row below", () => editor.chain().focus().addRowAfter().run()],
      ["Add a column on the right", () => editor.chain().focus().addColumnAfter().run()],
      ["Delete this row", () => editor.chain().focus().deleteRow().run()],
      ["Delete this column", () => editor.chain().focus().deleteColumn().run()],
      ["Delete the table", () => editor.chain().focus().deleteTable().run()],
    ];
    return (
      <div className="-m-1">
        {items.map(([label, run]) => (
          <button
            key={label}
            type="button"
            onMouseDown={keep}
            onClick={() => {
              run();
              close();
            }}
            className={cn("block w-full rounded-lg px-2.5 py-1.5 text-left text-[13.5px] hover:bg-navy-50", label.startsWith("Delete") ? "text-danger-600" : "text-navy-800")}
          >
            {label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <>
      <p className="mb-2 text-[13px] font-medium text-navy-700">{size.rows ? `${size.cols} columns, ${size.rows} rows` : "Choose the size"}</p>
      <div className="grid grid-cols-6 gap-1">
        {Array.from({ length: 36 }, (_, i) => {
          const cell = { rows: Math.floor(i / 6) + 1, cols: (i % 6) + 1 };
          return (
            <button
              key={i}
              type="button"
              aria-label={`${cell.cols} columns, ${cell.rows} rows`}
              onMouseDown={keep}
              onMouseEnter={() => setSize(cell)}
              onFocus={() => setSize(cell)}
              onClick={() => {
                editor.chain().focus().insertTable({ ...cell, withHeaderRow: true }).run();
                close();
              }}
              className={cn("h-6 rounded border", cell.rows <= size.rows && cell.cols <= size.cols ? "border-royal-500 bg-royal-100" : "border-navy-200 bg-white")}
            />
          );
        })}
      </div>
    </>
  );
}

const line = <span aria-hidden className="mx-0.5 h-5 w-px shrink-0 bg-navy-200" />;

/**
 * The tools of a word processor, for the text that was clicked last. Without `fonts`, `words` (with `onWord`)
 * or `onImage` (an announcement), those tools are left out.
 */
export function Toolbar({ editor, simple, fonts = [], words = [], baseSize, onImage, onWord }: { editor: Editor; simple: boolean; fonts?: EmailFont[]; words?: EmailInfo["placeholders"]; baseSize: number; onImage?: () => void; onWord?: (word: string) => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const look = e.getAttributes("textStyle");
      const level = (e.getAttributes("heading").level as number | undefined) ?? 0;
      const picture = e.isActive("image");
      return {
        undo: e.can().undo(),
        redo: e.can().redo(),
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        link: e.isActive("link"),
        bullets: e.isActive("bulletList"),
        numbers: e.isActive("orderedList"),
        table: e.isActive("table"),
        picture,
        width: picture ? (e.getAttributes("image").width as number) : 0,
        level,
        font: (look.fontFamily as string | null) ?? "system",
        size: (look.fontSize as number | null) ?? (level ? { 1: 26, 2: 21, 3: 18 }[level]! : null),
        color: (look.color as string | null) ?? null,
        back: (look.backgroundColor as string | null) ?? null,
        line: ((level ? e.getAttributes("heading") : e.getAttributes("paragraph")).lineHeight as number | null) ?? null,
        align: picture ? (e.getAttributes("image").align as string | null) : (ALIGN.find((a) => e.isActive({ textAlign: a.key }))?.key ?? null),
      };
    },
  });
  const size = s.size ?? baseSize;
  const look = (attrs: Record<string, string | number | null>) => editor.chain().focus().setMark("textStyle", attrs).removeEmptyTextStyle().run();
  const step = (by: 1 | -1) => {
    const next = by > 0 ? SIZES.find((x) => x > size) : SIZES.findLast((x) => x < size);
    if (next) look({ fontSize: next });
  };
  const inList = s.bullets || s.numbers;

  return (
    <div role="toolbar" aria-label="Format the text" className="flex items-center gap-0.5 overflow-x-auto px-2 py-1.5 sm:flex-wrap sm:gap-y-1">
      <Tool label="Undo" disabled={!s.undo} onClick={() => editor.chain().focus().undo().run()}>
        <Undo2 />
      </Tool>
      <Tool label="Redo" disabled={!s.redo} onClick={() => editor.chain().focus().redo().run()}>
        <Redo2 />
      </Tool>
      {line}
      {!simple && (
        <SelectMenu
          size="xs"
          ariaLabel="Style"
          className="w-[104px] shrink-0"
          value={String(s.level)}
          options={[
            { value: "0", label: "Normal" },
            { value: "1", label: "Heading 1" },
            { value: "2", label: "Heading 2" },
            { value: "3", label: "Heading 3" },
          ]}
          onChange={(v) => (v === "0" ? editor.chain().focus().setParagraph().run() : editor.chain().focus().setHeading({ level: Number(v) as 1 | 2 | 3 }).run())}
        />
      )}
      {fonts.length > 0 && <SelectMenu size="xs" ariaLabel="Font" className="w-[138px] shrink-0" value={s.font} options={fonts.map((f) => ({ value: f.key, label: f.label }))} onChange={(v) => look({ fontFamily: v === "system" ? null : v })} />}
      <Tool label="Smaller text" disabled={size <= SIZES[0]!} onClick={() => step(-1)}>
        <Minus />
      </Tool>
      <SelectMenu size="xs" ariaLabel="Text size" className="w-[62px] shrink-0" value={String(size)} options={[...new Set([...SIZES, size])].sort((a, b) => a - b).map((x) => ({ value: String(x), label: String(x) }))} onChange={(v) => look({ fontSize: Number(v) })} />
      <Tool label="Bigger text" disabled={size >= 72} onClick={() => step(1)}>
        <Plus />
      </Tool>
      {line}
      <Tool label="Bold" on={s.bold} onClick={() => editor.chain().focus().toggleBold().run()}>
        <Bold />
      </Tool>
      <Tool label="Italic" on={s.italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <Italic />
      </Tool>
      <Tool label="Underline" on={s.underline} onClick={() => editor.chain().focus().toggleUnderline().run()}>
        <Underline />
      </Tool>
      <Tool label="Strike through" on={s.strike} onClick={() => editor.chain().focus().toggleStrike().run()}>
        <Strikethrough />
      </Tool>
      <Pop label="Text colour" width={236} icon={<Baseline style={s.color ? { color: s.color } : undefined} />}>
        {() => <Colors value={s.color} none="Automatic" onPick={(color) => look({ color })} />}
      </Pop>
      <Pop label="Highlight" width={236} icon={<Highlighter style={s.back ? { backgroundColor: s.back, borderRadius: 3 } : undefined} />}>
        {() => <Colors value={s.back} none="None" onPick={(backgroundColor) => look({ backgroundColor })} />}
      </Pop>
      <Tool label="Clear the formatting" onClick={() => editor.chain().focus().unsetAllMarks().unsetTextAlign().updateAttributes("paragraph", { lineHeight: null }).run()}>
        <RemoveFormatting />
      </Tool>
      {line}
      {ALIGN.filter((a) => !s.picture || a.key !== "justify").map((a) => (
        <Tool key={a.key} label={a.label} on={s.align === a.key} onClick={() => (s.picture ? editor.chain().focus().updateAttributes("image", { align: a.key }).run() : editor.chain().focus().setTextAlign(a.key).run())}>
          <a.icon />
        </Tool>
      ))}
      {!simple && (
        <>
          <Pop label="Space between lines" width={150} icon={<UnfoldVertical />} disabled={s.picture}>
            {(close) => (
              <div className="-m-1">
                {[null, ...LINES].map((x) => (
                  <button
                    key={String(x)}
                    type="button"
                    aria-pressed={s.line === x}
                    onMouseDown={keep}
                    onClick={() => {
                      editor.chain().focus().updateAttributes("paragraph", { lineHeight: x }).updateAttributes("heading", { lineHeight: x }).run();
                      close();
                    }}
                    className={cn("block w-full rounded-lg px-2.5 py-1.5 text-left text-[13.5px] text-navy-800 hover:bg-navy-50", s.line === x && "bg-navy-50 font-semibold")}
                  >
                    {x ?? "Automatic"}
                  </button>
                ))}
              </div>
            )}
          </Pop>
          {line}
          <Tool label="List with dots" on={s.bullets} onClick={() => editor.chain().focus().toggleBulletList().run()}>
            <List />
          </Tool>
          <Tool label="List with numbers" on={s.numbers} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
            <ListOrdered />
          </Tool>
          {inList && (
            <>
              <Tool label="Move out" onClick={() => editor.chain().focus().liftListItem("listItem").run()}>
                <IndentDecrease />
              </Tool>
              <Tool label="Move in" onClick={() => editor.chain().focus().sinkListItem("listItem").run()}>
                <IndentIncrease />
              </Tool>
            </>
          )}
        </>
      )}
      {line}
      <Pop label="Link" width={280} on={s.link} icon={<Link2 />}>
        {(close) => <LinkBox editor={editor} close={close} />}
      </Pop>
      {!simple && (
        <>
          {onImage && (
            <Tool label="Add a picture" onClick={onImage}>
              <ImagePlus />
            </Tool>
          )}
          <Pop label="Table" width={216} on={s.table} icon={<Table2 />}>
            {(close) => <TableBox editor={editor} inTable={s.table} close={close} />}
          </Pop>
          <Tool label="Line across the page" onClick={() => editor.chain().focus().setHorizontalRule().run()}>
            <SeparatorHorizontal />
          </Tool>
        </>
      )}
      {words.length > 0 && onWord && (
      <Pop label="Add a name, course…" width={250} icon={<Braces />}>
        {(close) => (
          <>
            <p className="px-1 pb-1.5 text-[12.5px] leading-snug text-navy-500">The real value goes in when the email is sent.</p>
            {words.map((w) => (
              <button
                key={w.word}
                type="button"
                onMouseDown={keep}
                onClick={() => {
                  onWord(w.word);
                  close();
                }}
                className="block w-full rounded-lg px-2 py-1.5 text-left text-[13.5px] text-navy-700 hover:bg-navy-50"
              >
                <span translate="no" className="font-mono font-semibold text-royal-700">{`{${w.word}}`}</span> {w.label}
              </button>
            ))}
          </>
        )}
      </Pop>
      )}
      {s.picture && (
        <div role="group" aria-label="Picture" className="flex shrink-0 items-center gap-0.5">
          {line}
          {[25, 50, 75, 100].map((w) => (
            <button key={w} type="button" aria-pressed={s.width === w} aria-label={`Picture width ${w}%`} onMouseDown={keep} onClick={() => editor.chain().focus().updateAttributes("image", { width: w }).run()} className={cn(box, "text-[12.5px] font-semibold", s.width === w && "bg-navy-900 text-white hover:bg-navy-800")}>
              {w}%
            </button>
          ))}
          <Tool label="Delete the picture" onClick={() => editor.chain().focus().deleteSelection().run()}>
            <Trash2 className="text-danger-600" />
          </Tool>
        </div>
      )}
    </div>
  );
}
