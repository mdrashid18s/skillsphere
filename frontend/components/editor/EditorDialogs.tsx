"use client";

import { useEffect, useMemo, useState } from "react";
import { ImagePlus, Link2, Sigma } from "lucide-react";
import { Modal } from "@/components/common/Modal";
import { Button } from "@/components/common/Button";
import { mathToHtml } from "@/components/common/QuestionHtml";
import { ImageDrop } from "@/components/admin/ImageDrop";
import { adminService } from "@/services/admin.service";
import { useToast } from "@/contexts/ToastContext";
import { cn } from "@/utils/cn";
import type { MathAttrs } from "./extensions";

/**
 * Adding a picture: first "Do you want to add an image to …?" (Yes / No), then pick a file, see it,
 * and it is uploaded and placed at the cursor. Replacing an image skips the question.
 */
export function ImageDialog({
  open,
  target,
  replacing = false,
  onClose,
  onInsert,
}: {
  open: boolean;
  /** "this question", "option A", "the explanation" */
  target: string;
  replacing?: boolean;
  onClose: () => void;
  onInsert: (url: string) => void;
}) {
  const toast = useToast();
  const [step, setStep] = useState<"ask" | "upload">(replacing ? "upload" : "ask");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setStep(replacing ? "upload" : "ask");
      setFile(null);
    }
  }, [open, replacing]);

  const insert = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await adminService.uploadQuestionMedia(file);
      onInsert(url);
      toast.success(replacing ? "Image replaced" : "Image added", "Drag a corner to resize it, or a side to change only the width or height; use the image bar to align it.");
      onClose();
    } catch (e) {
      toast.error("Couldn’t upload the image", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (step === "ask") {
    return (
      <Modal
        open={open}
        onClose={onClose}
        size="sm"
        title={`Do you want to add an image to ${target}?`}
        description="Images are optional. Add a diagram, graph, map or photo only if the question needs one."
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              No, Continue Without Image
            </Button>
            <Button leftIcon={<ImagePlus className="h-4 w-4" />} onClick={() => setStep("upload")}>
              Yes, Add Image
            </Button>
          </>
        }
      >
        <p className="flex items-center gap-3 rounded-xl bg-surface px-4 py-3 text-sm text-navy-600">
          <ImagePlus className="h-5 w-5 shrink-0 text-royal-600" />
          The image is placed where the cursor is. You can resize, align, replace or delete it later.
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      locked={busy}
      size="md"
      title={replacing ? "Replace image" : `Add an image to ${target}`}
      description="It goes where the cursor is. You can resize, align, replace or delete it afterwards."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void insert()} loading={busy} disabled={!file}>
            {replacing ? "Replace image" : "Insert image"}
          </Button>
        </>
      }
    >
      <ImageDrop file={file} savedUrl={null} onFile={setFile} onRemove={() => setFile(null)} label="Image preview" pendingNote="uploads when inserted" />
    </Modal>
  );
}

const SNIPPETS: { label: string; tex: string; title: string }[] = [
  { label: "a/b", tex: "\\frac{a}{b}", title: "Fraction" },
  { label: "√x", tex: "\\sqrt{x}", title: "Square root" },
  { label: "ⁿ√x", tex: "\\sqrt[n]{x}", title: "nth root" },
  { label: "xⁿ", tex: "x^{n}", title: "Power" },
  { label: "xₙ", tex: "x_{n}", title: "Subscript" },
  { label: "∫", tex: "\\int_{a}^{b} f(x)\\,dx", title: "Integral" },
  { label: "Σ", tex: "\\sum_{i=1}^{n} i", title: "Sum" },
  { label: "lim", tex: "\\lim_{x \\to 0}", title: "Limit" },
  { label: "d/dx", tex: "\\frac{dy}{dx}", title: "Derivative" },
  { label: "→v", tex: "\\vec{v}", title: "Vector" },
  { label: "π", tex: "\\pi", title: "Pi" },
  { label: "θ", tex: "\\theta", title: "Theta" },
  { label: "α", tex: "\\alpha", title: "Alpha" },
  { label: "Δ", tex: "\\Delta", title: "Delta" },
  { label: "°", tex: "^{\\circ}", title: "Degree" },
  { label: "±", tex: "\\pm", title: "Plus–minus" },
  { label: "×", tex: "\\times", title: "Times" },
  { label: "÷", tex: "\\div", title: "Divide" },
  { label: "≤", tex: "\\le", title: "Less than or equal" },
  { label: "≥", tex: "\\ge", title: "Greater than or equal" },
  { label: "≠", tex: "\\neq", title: "Not equal" },
  { label: "→", tex: "\\rightarrow", title: "Arrow" },
  { label: "⇌", tex: "\\rightleftharpoons", title: "Equilibrium" },
  { label: "[ ]", tex: "\\begin{bmatrix} a & b \\\\ c & d \\end{bmatrix}", title: "Matrix" },
];

/** Write or change a formula in LaTeX, with buttons for common symbols and a live preview. */
export function MathDialog({ open, initial, onClose, onSave }: { open: boolean; initial: MathAttrs | null; onClose: () => void; onSave: (m: MathAttrs) => void }) {
  const [latex, setLatex] = useState("");
  const [display, setDisplay] = useState(false);
  useEffect(() => {
    if (open) {
      setLatex(initial?.latex ?? "");
      setDisplay(initial?.display ?? false);
    }
  }, [open, initial]);

  const preview = useMemo(() => (latex.trim() ? mathToHtml(latex, display) : ""), [latex, display]);
  const broken = preview.startsWith("<code>");

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={initial ? "Edit formula" : "Insert formula"}
      description="Write it in LaTeX, or start from a button below. The preview shows it exactly as students will."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<Sigma className="h-4 w-4" />} disabled={!latex.trim() || broken} onClick={() => (onSave({ latex: latex.trim(), display }), onClose())}>
            {initial ? "Update formula" : "Insert formula"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {SNIPPETS.map((s) => (
            <button
              key={s.title}
              type="button"
              title={s.title}
              onClick={() => setLatex((v) => (v ? `${v} ${s.tex}` : s.tex))}
              className="h-8 min-w-9 rounded-lg border border-navy-200 bg-white px-2 text-sm font-medium text-navy-800 transition hover:border-royal-300 hover:bg-royal-50"
            >
              {s.label}
            </button>
          ))}
        </div>
        <div>
          <label htmlFor="math-latex" className="mb-1.5 block text-sm font-medium text-navy-700">
            LaTeX
          </label>
          <textarea
            id="math-latex"
            rows={3}
            autoFocus
            value={latex}
            onChange={(e) => setLatex(e.target.value)}
            placeholder={"e.g. \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}"}
            spellCheck={false}
            className={cn(
              "w-full rounded-xl border bg-white px-3.5 py-2.5 font-mono text-[14px] focus:outline-none focus:ring-4",
              broken ? "border-danger-500/70 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100",
            )}
          />
          {broken && <p className="mt-1.5 text-[13px] text-danger-600">This formula has a mistake. Check the brackets and commands.</p>}
        </div>
        <div role="radiogroup" aria-label="Formula placement" className="inline-flex rounded-xl border border-navy-200 bg-white p-1 text-sm font-semibold">
          {[
            { v: false, label: "In the line" },
            { v: true, label: "On its own line" },
          ].map((o) => (
            <button key={o.label} type="button" role="radio" aria-checked={display === o.v} onClick={() => setDisplay(o.v)} className={cn("rounded-lg px-3 py-1.5 transition", display === o.v ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-navy-50")}>
              {o.label}
            </button>
          ))}
        </div>
        <div className="rounded-xl border border-navy-100 bg-surface px-4 py-4">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-navy-400">Preview</p>
          {preview ? <div className="overflow-x-auto text-lg text-navy-900" dangerouslySetInnerHTML={{ __html: preview }} /> : <p className="text-sm text-navy-400">The formula appears here as you type.</p>}
        </div>
      </div>
    </Modal>
  );
}

/** Add, change or remove a link on the selected text. */
export function LinkDialog({ open, initial, onClose, onSave }: { open: boolean; initial: string; onClose: () => void; onSave: (url: string | null) => void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (open) {
      setUrl(initial);
      setError("");
    }
  }, [open, initial]);

  const apply = () => {
    let v = url.trim();
    if (v && !/^(https?:\/\/|mailto:)/i.test(v)) v = `https://${v}`;
    if (v && !/^(https?:\/\/[^\s]+\.[^\s]+|mailto:[^\s]+@[^\s]+)$/i.test(v)) {
      setError("Enter a full web address, e.g. https://ncert.nic.in");
      return;
    }
    onSave(v || null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={initial ? "Edit link" : "Add link"}
      description="Students can open it in a new tab."
      footer={
        <>
          {initial && (
            <Button variant="outline" className="sm:mr-auto" onClick={() => (onSave(null), onClose())}>
              Remove link
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button leftIcon={<Link2 className="h-4 w-4" />} onClick={apply}>
            Apply
          </Button>
        </>
      }
    >
      <label htmlFor="link-url" className="mb-1.5 block text-sm font-medium text-navy-700">
        Web address
      </label>
      <input
        id="link-url"
        autoFocus
        value={url}
        onChange={(e) => (setUrl(e.target.value.replace(/\s/g, "")), setError(""))}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), apply())}
        placeholder="https://"
        className={cn("h-11 w-full rounded-xl border bg-white px-3 text-[15px] focus:outline-none focus:ring-4", error ? "border-danger-500/70 focus:ring-danger-50" : "border-navy-200 focus:border-primary-400 focus:ring-primary-100")}
      />
      {error && <p className="mt-1.5 text-[13px] text-danger-600">{error}</p>}
    </Modal>
  );
}
