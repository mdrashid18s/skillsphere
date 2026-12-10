import { BookOpenCheck, FileText, Medal, Smartphone, Target, Wallet } from "lucide-react";
import { cn } from "@/utils/cn";
import { SectionHeading } from "./SectionHeading";

const ITEMS = [
  { icon: BookOpenCheck, tone: "tone-success", title: "Solution for every question", body: "See the right answer with a step-by-step explanation after you submit." },
  { icon: Target, tone: "tone-info", title: "Practise one chapter or all", body: "Go as small as one topic, like Projectile Motion, or take a full-subject test." },
  { icon: Medal, tone: "tone-violet", title: "Know your rank", body: "See how you did against other students who took the same test." },
  { icon: FileText, tone: "tone-warning", title: "Notes for quick revision", body: "Short chapter-wise notes to revise before a test or an exam." },
  { icon: Wallet, tone: "tone-orange", title: "Pay only for what you need", body: "Buy a package for just your class or exam. No monthly bills." },
  { icon: Smartphone, tone: "tone-slate", title: "Works on phone and laptop", body: "Take tests on a phone, tablet or computer, wherever you study." },
];

export function WhyChoose() {
  return (
    <section id="about" className="scroll-mt-20 bg-white py-16 sm:py-20">
      <div className="container">
        <SectionHeading eyebrow="Why SkillSphere" title="Everything you need to prepare well" description="Made for school students and exam aspirants, so every test teaches you something." />
        {/* Phones: two compact cards per row (icon on top); tablets up: icon beside the text. */}
        <div className="mt-10 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
          {ITEMS.map((it) => (
            <div key={it.title} data-card className={cn("tint flex min-w-0 flex-col gap-3 rounded-2xl border bg-white p-4 shadow-card sm:flex-row sm:gap-4 sm:p-5", it.tone)}>
              <span className="icon-chip grid h-10 w-10 shrink-0 place-items-center rounded-xl sm:h-11 sm:w-11">
                <it.icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[14px] font-semibold leading-snug text-navy-900 sm:text-base">{it.title}</h3>
                <p className="mt-1 text-[12.5px] leading-relaxed text-navy-500 sm:text-[13.5px]">{it.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
