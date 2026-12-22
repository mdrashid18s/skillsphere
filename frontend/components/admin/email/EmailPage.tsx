"use client";

import type { CSSProperties, ReactNode } from "react";
import { EditorContent, type Editor } from "@tiptap/react";
import { Lock } from "lucide-react";
import { cn } from "@/utils/cn";
import { palette, type Palette } from "@/utils/emailColors";
import { withBase } from "@/utils/paths";
import type { EmailForm, EmailInfo } from "@/types/email";
import { EMAIL_ICONS } from "./icons";

export type Region = "heading" | "body" | "note";

/** The looks of resources/views/mail/designs in the backend, so writing here looks like the real email. Keep the two in step. */
function designLook(design: string, c: Palette) {
  const light = { ink: "#3A4458", strong: "#18202F", muted: "#69748A", line: "#E4E8EF", link: c.text, accent: c.base, on: c.on, card: "#FFFFFF", square: c.base, title: 28, heading: "#18202F", align: "left" as "left" | "center" };
  switch (design) {
    case "clean":
      return { ...light, page: "#FFFFFF", box: "#F6F7FA", border: "1px solid #E4E8EF", codeInk: "#18202F", pill: 8, logo: 34, name: { fontSize: 16, color: "#18202F" } };
    case "soft":
      return { ...light, page: c.tint, box: c.tint, border: `2px dashed ${c.text}`, codeInk: c.text, pill: 40, logo: 48, name: { fontSize: 14, color: c.text }, align: "center" as const };
    case "dark":
      return { ...light, ink: "#D5DCE8", strong: "#FFFFFF", muted: "#A3B0C5", line: "#2C3854", page: "#0B1120", card: "#151E33", box: "#1F2A44", border: "1px solid #3A486B", codeInk: "#FFFFFF", link: "#A9BAFF", accent: c.night, on: c.nightOn, square: c.night, heading: "#FFFFFF", pill: 12, title: 30, logo: 40, name: { fontSize: 18, color: "#FFFFFF" } };
    default:
      return { ...light, ink: "#333F55", line: "#E1E6EF", page: "#EDF0F6", box: c.tint, border: `1px solid ${c.tint}`, codeInk: c.text, square: c.glow, heading: c.on, pill: 12, title: 30, logo: 40, name: { fontSize: 18, color: c.on } };
  }
}

export const defaultLogo = (design: string) => ({ size: { clean: 34, soft: 48 }[design] ?? 40, align: design === "soft" ? ("center" as const) : ("left" as const) });

/** The email as a page you can write on. What the system puts in itself is shown, but can't be changed. */
export function EmailPage({ form, email, font, editors, errors }: { form: EmailForm; email: EmailInfo; font: string; editors: Record<Region, Editor>; errors: Partial<Record<Region, string>> }) {
  const color = palette(form.color);
  const look = designLook(form.design, color);
  const Icon = form.icon ? EMAIL_ICONS[form.icon] : undefined;
  const headingAlign = (form.heading.content?.[0]?.attrs?.textAlign as string | null | undefined) ?? look.align;
  const bold = !["clean", "soft", "dark"].includes(form.design);
  const { logo } = form;
  const ratio = logo.file?.width && logo.file.height ? logo.file.width / logo.file.height : 1;
  const height = Math.min(logo.size ?? look.logo, 480 / ratio);
  const side = { left: "flex-start", center: "center", right: "flex-end" }[logo.align ?? look.align];
  const vars = (size: number, gap: number, ink: string) =>
    ({ "--e-size": `${size}px`, "--e-gap": `${gap}px`, "--e-ink": ink, "--e-strong": look.strong, "--e-line": look.line, "--e-box": look.box, "--e-link": look.link, "--e-align": look.align }) as CSSProperties;

  const area = (key: Region, style: CSSProperties, className?: string) => (
    <div data-invalid={!!errors[key] || undefined}>
      <EditorContent editor={editors[key]} style={style} className={cn("email-doc", className)} />
      {errors[key] && (
        <p role="alert" className="-mt-1 mb-3 rounded-lg bg-danger-50 px-2.5 py-1.5 text-left font-sans text-[13px] text-danger-700">
          {errors[key]}
        </p>
      )}
    </div>
  );

  const top = (
    <>
      <div className="flex" style={{ justifyContent: side }}>
        <div className={cn("flex items-center", form.design === "soft" ? "flex-col gap-3" : "gap-[11px]")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded picture at its own size */}
          <img src={logo.file?.url ?? withBase("/logo-mark.png")} alt="Logo" style={{ height, width: height * ratio, maxWidth: "100%", ...(!logo.file && { borderRadius: height * 0.28, padding: height * 0.07, backgroundColor: "#FFFFFF" }) }} />
          {logo.name && <span style={{ ...look.name, fontWeight: 800 }}>SkillSphere</span>}
        </div>
      </div>
      {Icon && (
        <div className="flex pt-7" style={{ justifyContent: { center: "center", right: "flex-end" }[headingAlign] ?? "flex-start" }}>
          <span className="grid h-[60px] w-[60px] place-items-center rounded-[18px]" style={{ background: look.square, color: look.on }}>
            <Icon className="h-[30px] w-[30px]" aria-hidden />
          </span>
        </div>
      )}
      <div style={{ marginTop: Icon ? 18 : form.design === "soft" ? 14 : 30, marginBottom: bold ? 0 : 18 }}>{area("heading", { ...vars(look.title, 0, look.heading), fontWeight: 800, letterSpacing: "-0.5px" }, "email-title")}</div>
    </>
  );
  const content = (
    <>
      {area("body", vars(16, 16, look.ink))}
      {(email.code || email.details.length > 0 || email.hasButton) && (
        <div className="relative my-2 select-none" title="The system puts this in by itself">
          {email.code && (
            <Fixed style={{ background: look.box, border: look.border, color: look.codeInk }} className="py-5 text-center text-[28px] font-extrabold tracking-[8px] sm:text-[36px]">
              {email.code}
            </Fixed>
          )}
          {email.details.length > 0 && (
            <Fixed style={{ background: look.box }}>
              {email.details.map((d, i) => (
                <div key={d.label} className="flex gap-4 px-[18px] py-3 text-left text-[14px]" style={i ? { borderTop: `1px solid ${look.line}` } : undefined}>
                  <span className="w-[34%] shrink-0" style={{ color: look.muted }}>
                    {d.label}
                  </span>
                  <span className="min-w-0 whitespace-pre-line break-words font-semibold" style={{ color: look.strong }}>
                    {d.value}
                  </span>
                </div>
              ))}
            </Fixed>
          )}
          {email.hasButton && (
            <div className="mb-6" style={{ textAlign: look.align }}>
              <span className="inline-block max-w-full break-words px-[30px] py-3.5 text-[15.5px] font-bold" style={{ background: look.accent, color: look.on, borderRadius: look.pill }}>
                {form.button || "…"}
              </span>
            </div>
          )}
          <span className="absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-white text-navy-500 shadow ring-1 ring-navy-200">
            <Lock className="h-3 w-3" aria-hidden />
          </span>
        </div>
      )}
      <div className="pt-[18px]" style={{ borderTop: `1px solid ${look.line}` }}>
        {area("note", vars(13.5, 10, look.muted))}
      </div>
    </>
  );

  const pad = "px-[22px] sm:px-10";
  return (
    <div className="px-2 py-5 sm:px-3 sm:py-7" style={{ background: look.page, fontFamily: font }}>
      <div className="mx-auto max-w-[600px]">
        {bold ? (
          <>
            <div className={cn(pad, "pb-8 pt-[30px]")} style={{ background: color.base, borderRadius: "22px 22px 0 0" }}>
              {top}
            </div>
            <div className={cn(pad, "pb-6 pt-8")} style={{ background: look.card, borderRadius: "0 0 22px 22px" }}>
              {content}
            </div>
          </>
        ) : (
          <>
            {form.design === "clean" && <div className="h-[5px] rounded" style={{ background: color.base }} />}
            <div className={cn(pad, "pb-6 pt-[34px]")} style={{ background: look.card, borderRadius: form.design === "soft" ? 32 : form.design === "dark" ? 22 : 0, borderTop: form.design === "dark" ? `4px solid ${color.night}` : undefined }}>
              {top}
              {content}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Fixed({ style, className, children }: { style: CSSProperties; className?: string; children: ReactNode }) {
  return (
    <div className={cn("mb-6 rounded-2xl", className)} style={style}>
      {children}
    </div>
  );
}
