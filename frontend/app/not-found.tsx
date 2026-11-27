import { LayoutDashboard, MessageCircle } from "lucide-react";
import { ButtonLink } from "@/components/common/Button";
import { Logo } from "@/components/common/Logo";

export const metadata = { title: "Page not found" };

/** 404: two ways out — the dashboard, or ask the team. */
export default function NotFound() {
  return (
    <main id="main" className="relative isolate flex min-h-[100svh] flex-col bg-surface">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-dots [mask-image:radial-gradient(60%_60%_at_50%_45%,black,transparent)]" />

      <header className="container flex h-16 items-center">
        <Logo />
      </header>

      <div className="container flex flex-1 items-center justify-center py-12">
        <div className="w-full max-w-lg text-center">
          <p
            aria-hidden
            className="bg-gradient-to-b from-[#DCBC6E] to-[#A9843A] bg-clip-text font-display text-[104px] font-extrabold leading-none tracking-tighter text-transparent sm:text-[140px]"
          >
            404
          </p>
          <h1 className="mt-4 text-2xl font-bold text-navy-900 sm:text-3xl">Page not found</h1>
          <p className="mx-auto mt-3 max-w-md text-navy-500">The page you’re looking for doesn’t exist or has moved. Head back to your dashboard, or tell us what you were looking for.</p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <ButtonLink href="/dashboard" size="lg" leftIcon={<LayoutDashboard className="h-4 w-4" />}>
              Go to dashboard
            </ButtonLink>
            <ButtonLink href="/contact" size="lg" variant="outline" leftIcon={<MessageCircle className="h-4 w-4" />}>
              Contact us
            </ButtonLink>
          </div>
        </div>
      </div>
    </main>
  );
}
