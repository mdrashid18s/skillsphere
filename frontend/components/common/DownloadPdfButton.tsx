"use client";

import { useState, type RefObject } from "react";
import { Download } from "lucide-react";
import { Button, type ButtonProps } from "@/components/common/Button";
import { useToast } from "@/contexts/ToastContext";
import { downloadPagePdf } from "@/utils/pagePdf";

/** Makes a real PDF of the part of the page in `target` and downloads it (no print dialog). */
export function DownloadPdfButton({
  target,
  fileName,
  label = "Download PDF",
  ...props
}: Omit<ButtonProps, "onClick" | "loading"> & { target: RefObject<HTMLElement | null>; fileName: string; label?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      {...props}
      data-pdf-skip
      loading={busy}
      leftIcon={<Download className="h-4 w-4" />}
      onClick={async () => {
        if (!target.current) return;
        setBusy(true);
        try {
          await downloadPagePdf(target.current, fileName);
        } catch (e) {
          toast.error("Couldn’t make the PDF", e instanceof Error ? e.message : undefined);
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Preparing PDF…" : label}
    </Button>
  );
}
