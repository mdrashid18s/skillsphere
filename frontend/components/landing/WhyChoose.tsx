import { BookOpenCheck, CloudOff, Eye, Lock, Smartphone, Target } from "lucide-react";
import { SectionHeading } from "./SectionHeading";

const ITEMS = [
  { icon: Target, title: "Built around subtopics", body: "Go as narrow as Projectile Motion or as broad as a full subject." },
  { icon: BookOpenCheck, title: "Explanations for every question", body: "Review each answer with a worked explanation after you submit." },
  { icon: CloudOff, title: "Resilient by design", body: "Answers auto-save; a refresh or dropped connection won’t cost you progress." },
  { icon: Lock, title: "Fair and secure", body: "Server-side timing and answer keys that never reach the browser during a test." },
  { icon: Eye, title: "Distraction-free exam mode", body: "A calm, focused interface modelled on real computer-based tests." },
  { icon: Smartphone, title: "Works on any screen", body: "Desktop, tablet or phone — the layout adapts to you." },
];

export function WhyChoose() {
  return (
    <section id="about" className="scroll-mt-20 py-20 sm:py-24">
      <div className="container">
        <SectionHeading eyebrow="Why SkillSphere" title="Designed for real progress, not just practice" description="SkillSphere helps school students and exam aspirants practise with purpose — every test tells you something useful." />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {ITEMS.map((it) => (
            <div key={it.title} data-card className="flex gap-4 rounded-2xl border border-navy-100/70 bg-white p-5">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-accent-300">
                <it.icon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="font-semibold text-navy-900">{it.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-navy-500">{it.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
