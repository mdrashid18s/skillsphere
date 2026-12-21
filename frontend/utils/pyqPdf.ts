import type { PyqQuestionItem } from "@/services/extras.service";
import { formatKeys } from "./answerKeys";
import { withBase } from "@/utils/paths";

const A4 = { w: 595.28, h: 841.89 };
const MARGIN_X = 44;
const CONTENT_W = A4.w - MARGIN_X * 2;
const PAGE_TOP_CONTENT = 58;
const PAGE_BOTTOM = A4.h - 48;

/**
 * Normalises Unicode math/punctuation symbols into WinAnsi-safe ASCII/Latin-1 text
 * so jsPDF's built-in Helvetica font never prints missing-glyph boxes.
 */
function toPdfText(input: string | null | undefined): string {
  if (!input) return "";
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/CO₂/g, "CO2")
    .replace(/H₂O/g, "H2O")
    .replace(/O₂/g, "O2")
    .replace(/[₀₁₂₃₄₅₆₇₈₉]/g, (ch) => String("₀₁₂₃₄₅₆₇₈₉".indexOf(ch)))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (ch) => "^" + String("⁰¹²³⁴⁵⁶⁷⁸⁹".indexOf(ch)))
    .replace(/×/g, "x")
    .replace(/÷/g, "/")
    .replace(/[−–—]/g, "-")
    .replace(/[→⇒]/g, "->")
    .replace(/[←⇐]/g, "<-")
    .replace(/≤/g, "<=")
    .replace(/≥/g, ">=")
    .replace(/≠/g, "!=")
    .replace(/≈/g, "~=")
    .replace(/°/g, " deg")
    .replace(/π/g, "pi")
    .replace(/√/g, "sqrt ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/•/g, "*")
    .replace(/\$\$([\s\S]*?)\$\$/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "($1)/($2)")
    .replace(/\\sqrt\{([^}]+)\}/g, "sqrt($1)")
    .replace(/\\[a-zA-Z]+/g, " ")
    .replace(/[{}]/g, "")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

async function loadLogoPng(): Promise<{ dataUrl: string; ratio: number } | null> {
  if (typeof window === "undefined") return null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Logo load failed"));
      img.src = withBase("/logo.png");
    });
    const w = img.naturalWidth || 256;
    const h = img.naturalHeight || 256;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return { dataUrl: canvas.toDataURL("image/png"), ratio: w / h };
  } catch {
    return null;
  }
}

export interface BuildPyqPdfOptions {
  courseName: string;
  year: number;
  subjectName?: string | null;
  questions: PyqQuestionItem[];
  includeSolutions: boolean;
}

export interface GeneratedPyqPdf {
  blob: Blob;
  fileName: string;
}

/**
 * Generates an editorial, clean A4 vector PDF:
 *  - Cover Page (Page 1): SkillSphere logo, paper title, PYQ details table, subject breakdown & instructions
 *  - Questions Pages (Page 2+): Clean grouped questions with crisp 4-option layout
 *  - Answer Key & Solutions Pages (when enabled): Quick answer grid + concise explanations
 */
export async function buildPyqPdf({
  courseName,
  year,
  subjectName,
  questions,
  includeSolutions,
}: BuildPyqPdfOptions): Promise<GeneratedPyqPdf> {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), loadLogoPng()]);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "portrait", compress: true });

  const safeCourse = toPdfText(courseName) || "Course";
  const safeSubject = subjectName ? toPdfText(subjectName) : "All Subjects";
  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 4), 0);

  // Compute subject summary breakdown
  const subjectStatsMap = new Map<string, { name: string; count: number; marks: number }>();
  for (const q of questions) {
    const sName = toPdfText(q.subject || safeSubject) || "General";
    const cur = subjectStatsMap.get(sName) ?? { name: sName, count: 0, marks: 0 };
    cur.count += 1;
    cur.marks += q.marks || 4;
    subjectStatsMap.set(sName, cur);
  }
  const subjectStats = [...subjectStatsMap.values()];

  /* ================================================================
   * PAGE 1 — CLEAN EDITORIAL COVER PAGE WITH LOGO & PYQ DETAILS
   * ================================================================ */
  // Top brand accent strip
  doc.setFillColor(24, 32, 47); // #18202F
  doc.rect(0, 0, A4.w, 8, "F");
  doc.setFillColor(62, 85, 200); // #3E55C8
  doc.rect(0, 8, A4.w, 2.5, "F");

  // Centered SkillSphere logo mark + wordmark
  let cy = 62;
  if (logo) {
    const boxSize = 58;
    const boxX = (A4.w - boxSize) / 2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(220, 226, 236);
    doc.roundedRect(boxX, cy, boxSize, boxSize, 12, 12, "FD");
    const pad = 8;
    const maxDim = boxSize - pad * 2;
    const drawW = logo.ratio >= 1 ? maxDim : maxDim * logo.ratio;
    const drawH = logo.ratio >= 1 ? maxDim / logo.ratio : maxDim;
    doc.addImage(logo.dataUrl, "PNG", boxX + (boxSize - drawW) / 2, cy + (boxSize - drawH) / 2, drawW, drawH);
    cy += boxSize + 14;
  } else {
    cy += 10;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(24, 32, 47);
  doc.text("SkillSphere", A4.w / 2, cy, { align: "center" });

  cy += 16;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(62, 85, 200);
  doc.text("OFFICIAL PREVIOUS YEAR QUESTION PAPER ARCHIVE", A4.w / 2, cy, { align: "center" });

  // Horizontal separator rule
  cy += 22;
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN_X + 40, cy, A4.w - MARGIN_X - 40, cy);

  // Main cover title
  cy += 34;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(22);
  doc.setTextColor(24, 32, 47);
  doc.text(`${safeCourse} - ${year}`, A4.w / 2, cy, { align: "center" });

  cy += 22;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  doc.setTextColor(70, 81, 101);
  doc.text(`Previous Year Question Paper  (${safeSubject})`, A4.w / 2, cy, { align: "center" });

  // PYQ Paper Details Box
  cy += 34;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(211, 218, 230);
  doc.roundedRect(MARGIN_X, cy, CONTENT_W, 134, 8, 8, "FD");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(24, 32, 47);
  doc.text("PAPER DETAILS", MARGIN_X + 18, cy + 22);
  doc.setDrawColor(226, 232, 240);
  doc.line(MARGIN_X + 18, cy + 30, MARGIN_X + CONTENT_W - 18, cy + 30);

  const detailRows: [string, string, string, string][] = [
    ["Course / Class", safeCourse, "Exam Year", String(year)],
    ["Total Questions", `${questions.length} Questions`, "Maximum Marks", `${totalMarks} Marks`],
    ["Subject Scope", safeSubject, "Marking Scheme", "+4 Correct  |  -1 Wrong"],
    [
      "Paper Format",
      includeSolutions ? "Questions + Answer Key & Solutions" : "Practice Question Paper Only",
      "Archive Code",
      `SS-PYQ-${year}-${questions.length}Q`,
    ],
  ];

  let dy = cy + 50;
  const colMid = MARGIN_X + CONTENT_W / 2 + 10;
  for (const [l1, v1, l2, v2] of detailRows) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(91, 102, 121);
    doc.text(l1, MARGIN_X + 18, dy);
    doc.text(l2, colMid, dy);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(24, 32, 47);
    doc.text(toPdfText(v1).slice(0, 34), MARGIN_X + 104, dy);
    doc.text(toPdfText(v2).slice(0, 34), colMid + 82, dy);
    dy += 22;
  }

  cy += 156;

  // Subject breakdown table (when room permits cleanly)
  if (subjectStats.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(24, 32, 47);
    doc.text("SUBJECT-WISE BREAKDOWN", MARGIN_X, cy);
    cy += 10;

    // Table header
    doc.setFillColor(24, 32, 47);
    doc.roundedRect(MARGIN_X, cy, CONTENT_W, 24, 4, 4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("Subject", MARGIN_X + 14, cy + 15.5);
    doc.text("Questions", MARGIN_X + CONTENT_W - 140, cy + 15.5, { align: "right" });
    doc.text("Marks", MARGIN_X + CONTENT_W - 18, cy + 15.5, { align: "right" });
    cy += 24;

    const visibleRows = subjectStats.slice(0, 8);
    visibleRows.forEach((s, idx) => {
      doc.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      doc.setDrawColor(232, 236, 243);
      doc.rect(MARGIN_X, cy, CONTENT_W, 22, "FD");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.2);
      doc.setTextColor(37, 46, 64);
      doc.text(s.name, MARGIN_X + 14, cy + 14.5);
      doc.text(String(s.count), MARGIN_X + CONTENT_W - 140, cy + 14.5, { align: "right" });
      doc.text(String(s.marks), MARGIN_X + CONTENT_W - 18, cy + 14.5, { align: "right" });
      cy += 22;
    });

    // Total footer row
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(211, 218, 230);
    doc.rect(MARGIN_X, cy, CONTENT_W, 23, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(24, 32, 47);
    doc.text("Total", MARGIN_X + 14, cy + 15);
    doc.text(String(questions.length), MARGIN_X + CONTENT_W - 140, cy + 15, { align: "right" });
    doc.text(String(totalMarks), MARGIN_X + CONTENT_W - 18, cy + 15, { align: "right" });
    cy += 38;
  }

  // Instructions block at lower cover area
  if (cy + 92 < PAGE_BOTTOM) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(211, 218, 230);
    doc.roundedRect(MARGIN_X, cy, CONTENT_W, 92, 6, 6, "FD");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(24, 32, 47);
    doc.text("GENERAL INSTRUCTIONS", MARGIN_X + 16, cy + 20);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.8);
    doc.setTextColor(70, 81, 101);
    const instructions = [
      "1. Each question has four options (A), (B), (C) and (D) with one correct answer.",
      "2. Topic name and marks weightage are mentioned neatly above each question.",
      includeSolutions
        ? "3. Complete Answer Key & Detailed Solutions are included after the final question."
        : "3. Solve all questions first; enable Answer Key & Solutions in the archive to self-check.",
    ];
    let iy = cy + 38;
    for (const line of instructions) {
      doc.text(line, MARGIN_X + 16, iy);
      iy += 16;
    }
  }

  /* ================================================================
   * PAGE 2+ — SIMPLE, CLEAN & PROFESSIONAL QUESTIONS
   * ================================================================ */
  doc.addPage();
  let y = PAGE_TOP_CONTENT;

  const ensureSpace = (needed: number) => {
    if (y + needed > PAGE_BOTTOM) {
      doc.addPage();
      y = PAGE_TOP_CONTENT;
    }
  };

  let lastSubject: string | null = null;

  questions.forEach((q, idx) => {
    const subjLabel = toPdfText(q.subject || safeSubject);
    if (subjLabel && subjLabel !== lastSubject) {
      ensureSpace(46);
      doc.setFillColor(244, 246, 250);
      doc.roundedRect(MARGIN_X, y, CONTENT_W, 24, 4, 4, "F");
      doc.setFillColor(62, 85, 200);
      doc.rect(MARGIN_X, y, 3.5, 24, "F");
      doc.setTextColor(24, 32, 47);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.8);
      doc.text(subjLabel.toUpperCase(), MARGIN_X + 12, y + 15.5);
      y += 36;
      lastSubject = subjLabel;
    }

    const qNum = `Q${idx + 1}.`;
    const stem = toPdfText(q.text);
    const topicName = toPdfText(q.topic || "General");
    const marksLabel = `${q.marks || 4} Marks`;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    const stemLines: string[] = doc.splitTextToSize(`${qNum}  ${stem}`, CONTENT_W);

    const optTexts = q.options.map((opt) => `(${opt.key})  ${toPdfText(opt.text)}`);
    const canTwoCol = optTexts.length === 4 && optTexts.every((t) => t.length <= 36);

    const optLinesList = canTwoCol
      ? []
      : optTexts.map((t) => doc.splitTextToSize(t, CONTENT_W - 18) as string[]);

    const estimatedOptH = canTwoCol
      ? 36
      : optLinesList.reduce((sum, lines) => sum + lines.length * 13.5 + 3, 0);

    const estimatedH = 14 + stemLines.length * 14.5 + 4 + estimatedOptH + 16;
    ensureSpace(Math.min(estimatedH, 260));

    // Topic & Marks line (clean, minimal)
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(115, 126, 145);
    doc.text(`${topicName}  |  ${marksLabel}`, MARGIN_X, y);
    y += 13;

    // Question stem
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(24, 32, 47);
    stemLines.forEach((line) => {
      ensureSpace(16);
      doc.text(line, MARGIN_X, y);
      y += 14.5;
    });
    y += 5;

    // Options (2x2 clean grid when compact, single-column indented otherwise)
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.8);
    doc.setTextColor(45, 55, 72);

    if (canTwoCol) {
      ensureSpace(34);
      const halfW = CONTENT_W / 2;
      doc.text(optTexts[0], MARGIN_X + 14, y);
      doc.text(optTexts[1], MARGIN_X + halfW + 10, y);
      y += 16;
      doc.text(optTexts[2], MARGIN_X + 14, y);
      doc.text(optTexts[3], MARGIN_X + halfW + 10, y);
      y += 14;
    } else {
      optLinesList.forEach((lines) => {
        ensureSpace(lines.length * 13.5 + 4);
        lines.forEach((line) => {
          doc.text(line, MARGIN_X + 14, y);
          y += 13.5;
        });
        y += 2;
      });
    }

    // Subtle divider line
    doc.setDrawColor(232, 236, 243);
    doc.line(MARGIN_X, y + 4, MARGIN_X + CONTENT_W, y + 4);
    y += 18;
  });

  /* ================================================================
   * ANSWER KEY & SOLUTIONS SECTION (SIMPLE & STRUCTURED)
   * ================================================================ */
  if (includeSolutions && questions.length > 0) {
    doc.addPage();
    y = PAGE_TOP_CONTENT;

    doc.setFillColor(24, 32, 47);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, 28, 4, 4, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(`ANSWER KEY & SOLUTIONS  —  ${safeCourse} (${year})`, MARGIN_X + 14, y + 18);
    y += 42;

    // Quick Answer Key Table (5 columns)
    doc.setFontSize(9);
    const colW = CONTENT_W / 5;
    questions.forEach((q, i) => {
      const col = i % 5;
      if (col === 0) ensureSpace(20);
      const x = MARGIN_X + col * colW;
      doc.setFillColor(244, 246, 250);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, y, colW - 6, 17, 3, 3, "FD");
      doc.setTextColor(24, 32, 47);
      doc.setFont("helvetica", "bold");
      doc.text(`Q${i + 1} :  (${formatKeys(q.correctOption)})`, x + 10, y + 11.5);
      if (col === 4 || i === questions.length - 1) {
        y += 23;
      }
    });

    y += 12;
    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN_X, y, MARGIN_X + CONTENT_W, y);
    y += 18;

    questions.forEach((q, idx) => {
      const exp = toPdfText(q.explanation || "Correct option aligns with the official solution key.");
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      const expLines: string[] = doc.splitTextToSize(exp, CONTENT_W - 14);
      ensureSpace(22 + expLines.length * 13.5);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(24, 32, 47);
      doc.text(`Q${idx + 1}.  Answer: (${formatKeys(q.correctOption)})`, MARGIN_X, y);
      y += 14;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.4);
      doc.setTextColor(70, 81, 101);
      expLines.forEach((line) => {
        ensureSpace(14);
        doc.text(line, MARGIN_X + 14, y);
        y += 13.5;
      });
      y += 9;
    });
  }

  /* ================================================================
   * RUNNING HEADER (PAGE 2+) & FOOTER (ALL PAGES)
   * ================================================================ */
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);

    if (p > 1) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.2);
      doc.setTextColor(91, 102, 121);
      doc.text(`SkillSphere  |  ${safeCourse} (${year}) PYQ`, MARGIN_X, 26);
      doc.setFont("helvetica", "normal");
      doc.text(safeSubject, MARGIN_X + CONTENT_W, 26, { align: "right" });
      doc.setDrawColor(226, 232, 240);
      doc.line(MARGIN_X, 34, MARGIN_X + CONTENT_W, 34);
    }

    doc.setDrawColor(226, 232, 240);
    doc.line(MARGIN_X, A4.h - 32, MARGIN_X + CONTENT_W, A4.h - 32);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    doc.setTextColor(125, 136, 157);
    doc.text(
      p === 1 ? "SkillSphere Learning Portal  |  Official PYQ Archive" : `${safeCourse} (${year})  |  SkillSphere`,
      MARGIN_X,
      A4.h - 18,
    );
    doc.text(`Page ${p} of ${pageCount}`, MARGIN_X + CONTENT_W, A4.h - 18, { align: "right" });
  }

  const slug = safeCourse.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
  const fileName = `${slug || "Course"}-PYQ-${year}.pdf`;
  return { blob: doc.output("blob"), fileName };
}
