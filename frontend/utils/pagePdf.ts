/**
 * "Download PDF" for pages (result, detailed analysis, receipt): a real .pdf file, not the print dialog.
 *
 * The page is turned into pictures block by block (html2canvas) and laid out on A4 pages (jsPDF):
 *  - blocks are the elements marked `data-pdf-block`, else the direct children of the root;
 *  - a block never splits across pages unless it is taller than a whole page;
 *  - anything marked `data-pdf-skip` or `print:hidden` (buttons, menus) is left out.
 * The libraries load only on click (they are large).
 */

const A4 = { w: 595.28, h: 841.89 }; // points
const MARGIN = 28;
const GAP = 10;

const skip = (el: Element) => el.hasAttribute?.("data-pdf-skip") || (el as HTMLElement).classList?.contains("print:hidden");

/**
 * Every picture inside `root`, fully loaded. Pictures further down load only when scrolled near
 * (loading="lazy"), so they are switched to load now; otherwise they would be blank (or never finish).
 */
export async function loadAllImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll("img"));
  imgs.forEach((img) => {
    if (img.loading === "lazy") img.loading = "eager";
  });
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? null
        : new Promise((r) => {
            img.addEventListener("load", r, { once: true });
            img.addEventListener("error", r, { once: true });
          }),
    ),
  );
}

export async function downloadPagePdf(root: HTMLElement, fileName: string): Promise<void> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  await document.fonts?.ready;
  await loadAllImages(root);

  const marked = Array.from(root.querySelectorAll<HTMLElement>("[data-pdf-block]"));
  const blocks = (marked.length ? marked : (Array.from(root.children) as HTMLElement[])).filter((b) => !skip(b) && b.offsetParent !== null && b.getBoundingClientRect().height > 0);

  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });
  const width = A4.w - MARGIN * 2;
  const bottom = A4.h - MARGIN;
  let y = MARGIN;
  let first = true;

  for (const block of blocks) {
    const canvas = await html2canvas(block, { scale: 2, useCORS: true, logging: false, backgroundColor: "#ffffff", ignoreElements: skip });
    if (!canvas.width || !canvas.height) continue;
    const ptPerPx = width / canvas.width;
    const height = canvas.height * ptPerPx;

    if (height <= bottom - MARGIN) {
      // Fits on one page: start a new page if it doesn't fit on this one.
      if (!first && y + height > bottom) {
        pdf.addPage();
        y = MARGIN;
      }
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", MARGIN, y, width, height);
      y += height + GAP;
    } else {
      // Taller than a page: cut it into page-tall slices.
      if (!first && y > MARGIN) {
        pdf.addPage();
        y = MARGIN;
      }
      const slicePx = Math.floor((bottom - MARGIN) / ptPerPx);
      for (let top = 0; top < canvas.height; top += slicePx) {
        const h = Math.min(slicePx, canvas.height - top);
        const slice = document.createElement("canvas");
        slice.width = canvas.width;
        slice.height = h;
        const ctx = slice.getContext("2d");
        if (!ctx) break;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, slice.width, h);
        ctx.drawImage(canvas, 0, top, canvas.width, h, 0, 0, canvas.width, h);
        if (top > 0) {
          pdf.addPage();
          y = MARGIN;
        }
        pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", MARGIN, y, width, h * ptPerPx);
        y += h * ptPerPx + GAP;
      }
    }
    first = false;
  }

  pdf.save(fileName);
}

/** A safe file name: "Class-12-Physics-Kinematics-analysis.pdf". */
export const pdfFileName = (...parts: (string | null | undefined)[]) =>
  `${parts.filter(Boolean).join(" ").trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "document"}.pdf`;
