import { ButtonLink } from "@/components/common/Button";
import { Logo } from "@/components/common/Logo";

export default function NotFound() {
  return (
    <main id="main" className="grid min-h-screen place-items-center bg-dots px-6">
      <div className="text-center">
        <Logo className="mb-10" />
        <p className="font-display text-sm font-semibold text-primary-700">404</p>
        <h1 className="mt-2 text-2xl font-bold text-navy-900 sm:text-3xl">This page took a different path</h1>
        <p className="mt-2 text-navy-500">The page you’re looking for doesn’t exist or has moved.</p>
        <ButtonLink href="/" className="mt-8">
          Back to home
        </ButtonLink>
      </div>
    </main>
  );
}
