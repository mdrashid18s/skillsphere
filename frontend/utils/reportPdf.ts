/**
 * Parent report → PDF → WhatsApp, without a WhatsApp API.
 *  - reportToPdf: a picture of the rendered report (html2canvas) on A4 pages (jsPDF), so the PDF looks
 *    exactly like the report page. Longer reports continue on more pages.
 *  - sendOnWhatsApp: on a phone, the share screen opens with the PDF attached (pick WhatsApp);
 *    on a computer, the PDF is uploaded and a WhatsApp chat with the parent's number opens with a
 *    message that links to it (the parent taps the link to open the PDF).
 * The libraries load only when a report is made (they are large).
 */

const A4 = { w: 595.28, h: 841.89 }; // points

/** The PDF, and a 1200×630 picture of the report's top for link previews (WhatsApp shows it under the message). */
export interface ReportFiles {
  pdf: File;
  preview: File | null;
}

const PREVIEW = { w: 1200, h: 630 };

async function previewOf(canvas: HTMLCanvasElement): Promise<File | null> {
  const out = document.createElement("canvas");
  out.width = PREVIEW.w;
  out.height = PREVIEW.h;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, out.width, out.height);
  // Full width of the report, top part only, scaled to fill the picture.
  const srcH = Math.min(canvas.height, Math.round((canvas.width * PREVIEW.h) / PREVIEW.w));
  ctx.drawImage(canvas, 0, 0, canvas.width, srcH, 0, 0, PREVIEW.w, Math.round((srcH * PREVIEW.w) / canvas.width));
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/jpeg", 0.85));
  return blob ? new File([blob], "preview.jpg", { type: "image/jpeg" }) : null;
}

export async function reportToPdf(el: HTMLElement, fileName: string): Promise<ReportFiles> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import("html2canvas"), import("jspdf")]);
  // Fonts and the logo must be loaded, or the picture is taken with fallbacks.
  await document.fonts?.ready;
  await Promise.all(
    Array.from(el.querySelectorAll("img")).map((img) => (img.complete ? null : new Promise((r) => ((img.onload = r), (img.onerror = r))))),
  );

  const canvas = await html2canvas(el, { scale: 2, useCORS: true, logging: false, backgroundColor: "#ffffff", windowWidth: el.scrollWidth });
  const pdf = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });

  // Width fills the page; the picture is cut into page-tall slices.
  const pxPerPt = canvas.width / A4.w;
  const sliceH = Math.floor(A4.h * pxPerPt);
  for (let y = 0, page = 0; y < canvas.height; y += sliceH, page++) {
    const h = Math.min(sliceH, canvas.height - y);
    const slice = document.createElement("canvas");
    slice.width = canvas.width;
    slice.height = h;
    const ctx = slice.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, slice.width, h);
    ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
    if (page > 0) pdf.addPage();
    pdf.addImage(slice.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, A4.w, h / pxPerPt);
  }

  return { pdf: new File([pdf.output("blob")], fileName, { type: "application/pdf" }), preview: await previewOf(canvas) };
}

/** A safe file name: "Aarav-Sharma-progress-report.pdf". */
export const reportFileName = (name: string) => `${name.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "student"}-progress-report.pdf`;

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** True on phones and tablets (touch first), where the share screen can hand the PDF to WhatsApp. */
const isTouchDevice = () => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;

/**
 * Must run straight from the click (no waiting before it), or the browser blocks the share screen /
 * new tab. The PDF is made beforehand.
 *  - Phone: the share screen opens with the PDF attached (pick WhatsApp and the parent).
 *  - Computer: a WhatsApp chat link can only carry text, so the PDF is uploaded first (`uploadLink`)
 *    and the message to the parent's number carries a link that opens the PDF.
 * Returns how it was sent, and the link when one was made.
 */
export async function sendOnWhatsApp(
  file: File,
  mobile: string,
  message: string,
  uploadLink: () => Promise<string>,
): Promise<{ how: "shared" | "link"; link?: string }> {
  if (isTouchDevice() && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: file.name, text: message });
    return { how: "shared" };
  }
  // Open the tab now, while still inside the click (a tab opened after the upload would be blocked).
  const tab = window.open("about:blank", "_blank");
  try {
    const link = await uploadLink();
    // The link goes last so WhatsApp shows its preview (the report picture) under the message.
    const text = `${message}\n\n📊 Tap to open the full report (PDF), valid for 7 days:\n${link}`;
    const chat = `https://wa.me/91${mobile}?text=${encodeURIComponent(text)}`;
    if (tab && !tab.closed) tab.location.href = chat;
    else window.open(chat, "_blank", "noopener");
    return { how: "link", link };
  } catch (e) {
    tab?.close();
    throw e;
  }
}
