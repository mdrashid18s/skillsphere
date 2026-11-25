"use client";

import { useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { adminReportsService } from "@/services/extras.service";
import type { AdminQuestion } from "@/types/admin";

/** Diagram / photo of a saved question: upload, replace or remove (JPG, PNG, WebP or GIF, up to 4 MB). */
export function QuestionImageEditor({ question, onChange }: { question: AdminQuestion; onChange: (q: AdminQuestion) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const upload = async (file: File) => {
    if (file.size > 4 * 1024 * 1024) {
      toast.error("Image too large", "Use an image of 4 MB or smaller.");
      return;
    }
    setBusy(true);
    try {
      onChange(await adminReportsService.uploadQuestionImage(question.id, file));
      toast.success("Image saved");
    } catch (e) {
      toast.error("Couldn't upload the image", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      onChange(await adminReportsService.deleteQuestionImage(question.id));
      toast.success("Image removed");
    } catch (e) {
      toast.error("Couldn't remove the image", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-dashed border-navy-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-navy-900">Diagram or photo</p>
          <p className="text-xs text-navy-500">Shown under the question text. JPG, PNG, WebP or GIF, up to 4 MB.</p>
        </div>
        <div className="flex gap-2">
          <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
          <Button size="sm" variant="outline" loading={busy} leftIcon={<ImagePlus className="h-4 w-4" />} onClick={() => input.current?.click()}>
            {question.imageUrl ? "Replace" : "Add image"}
          </Button>
          {question.imageUrl && (
            <Button size="sm" variant="ghost" disabled={busy} leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => void remove()}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {question.imageUrl && (
        // eslint-disable-next-line @next/next/no-img-element -- served by the API
        <img src={question.imageUrl} alt="Question diagram" className="mt-3 max-h-56 rounded-xl border border-navy-100 object-contain" />
      )}
    </div>
  );
}
