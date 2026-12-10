"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { cn } from "@/utils/cn";

export const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/gif";
const MAX_MB = 4;

/**
 * Drag-and-drop (or click) box for one image: a question's diagram or an answer option's picture.
 * Shows the picked file (or the saved image) as a preview with Replace / Remove. The file is only
 * kept here; the form uploads it after the question is saved.
 */
export function ImageDrop({
  file,
  savedUrl,
  onFile,
  onRemove,
  label,
  compact = false,
  error,
  pendingNote = "uploads on save",
}: {
  file: File | null;
  /** The image already saved on the question (null once removed). */
  savedUrl: string | null;
  onFile: (f: File) => void;
  onRemove: () => void;
  label: string;
  compact?: boolean;
  error?: string;
  /** Shown after a picked file's name and size. */
  pendingNote?: string;
}) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const src = preview ?? savedUrl;

  const take = (f: File | undefined) => {
    if (!f) return;
    if (!IMAGE_TYPES.split(",").includes(f.type)) {
      toast.error("Not an image", "Use a JPG, PNG, WebP or GIF image.");
      return;
    }
    if (f.size > MAX_MB * 1024 * 1024) {
      toast.error("Image too large", `Use an image of ${MAX_MB} MB or smaller.`);
      return;
    }
    onFile(f);
  };

  const picker = <input ref={input} type="file" accept={IMAGE_TYPES} className="hidden" onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ""))} />;

  if (src) {
    return (
      <div className={cn("relative overflow-hidden rounded-xl border border-navy-200 bg-white", compact ? "p-1.5" : "p-2")}>
        {picker}
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview or API image */}
        <img src={src} alt={label} className={cn("w-full rounded-lg object-contain", compact ? "h-28" : "max-h-64")} />
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
          <span className="min-w-0 truncate text-[11px] text-navy-500">{file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB · ${pendingNote}` : "Saved image"}</span>
          <span className="flex shrink-0 gap-1">
            <button type="button" onClick={() => input.current?.click()} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-navy-700 hover:bg-navy-50">
              <RefreshCw className="h-3 w-3" /> Replace
            </button>
            <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-danger-600 hover:bg-danger-50">
              <Trash2 className="h-3 w-3" /> Remove
            </button>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div>
      {picker}
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files?.[0]);
        }}
        className={cn(
          "flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed text-center transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-primary-100",
          compact ? "h-28 px-2" : "h-40 px-4",
          over ? "border-accent-400 bg-accent-50" : error ? "border-danger-400 bg-danger-50/40" : "border-navy-200 bg-surface hover:border-navy-400",
        )}
      >
        {compact ? <ImagePlus className="h-5 w-5 text-navy-400" /> : <UploadCloud className="h-7 w-7 text-navy-400" />}
        <span className={cn("font-semibold text-navy-700", compact ? "text-xs" : "text-sm")}>{over ? "Drop the image here" : compact ? "Drop or click" : "Drag and drop the image, or click to choose"}</span>
        {!compact && <span className="text-xs text-navy-500">JPG, PNG, WebP or GIF · up to {MAX_MB} MB</span>}
      </button>
      {error && <p className="mt-1.5 text-[13px] text-danger-600">{error}</p>}
    </div>
  );
}
