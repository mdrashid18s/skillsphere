import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Mail } from "lucide-react";
import { withBase } from "@/utils/paths";

export const metadata: Metadata = { title: "Page not found", robots: { index: false, follow: true } };

/** The "0" of 404: a gold magnifying glass with an exclamation mark, and three spark lines. */
function Magnifier() {
  return (
    <svg viewBox="0 0 200 220" className="relative -mx-[0.04em] h-[1.12em] w-auto shrink-0 translate-y-[0.1em]" aria-hidden>
      <defs>
        <linearGradient id="nf-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFD873" />
          <stop offset="0.45" stopColor="#F2B428" />
          <stop offset="1" stopColor="#D08A12" />
        </linearGradient>
        <linearGradient id="nf-handle" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F6C343" />
          <stop offset="1" stopColor="#D48A10" />
        </linearGradient>
        <filter id="nf-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#1C2541" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* sparks */}
      <g stroke="#F4B52C" strokeWidth="9" strokeLinecap="round">
        <line x1="166" y1="8" x2="168" y2="30" />
        <line x1="188" y1="22" x2="178" y2="40" />
        <line x1="198" y1="52" x2="182" y2="58" />
      </g>

      <g filter="url(#nf-soft)">
        {/* handle */}
        <rect x="128" y="146" width="22" height="18" rx="4" fill="#1F2433" transform="rotate(-45 139 155)" />
        <rect x="138" y="160" width="30" height="62" rx="12" fill="url(#nf-handle)" transform="rotate(-45 153 191)" />
        {/* lens */}
        <circle cx="92" cy="104" r="68" fill="#fff" stroke="url(#nf-gold)" strokeWidth="20" />
        <path d="M52 76 A50 50 0 0 1 84 52" fill="none" stroke="#FFF1C9" strokeWidth="6" strokeLinecap="round" opacity="0.9" />
        {/* "!" */}
        <rect x="80" y="58" width="24" height="64" rx="12" fill="#131A2A" />
        <circle cx="92" cy="144" r="13" fill="#131A2A" />
      </g>
    </svg>
  );
}

/** Solid house with a door cut out and a chimney (the design's dashboard icon). */
function HouseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M16.5 4.5h2.5v4.2l-2.5-2.2z" />
      <path fillRule="evenodd" d="M12 2.6 1.9 11.4a.9.9 0 0 0 1.2 1.35L4 12v8.4c0 .6.5 1 1 1h14c.5 0 1-.4 1-1V12l.9.75a.9.9 0 0 0 1.2-1.35zM10 21.4v-5.4a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5.4z" />
    </svg>
  );
}

/** 404: the student "missed a question". Two ways out: the dashboard or the contact page. */
export default function NotFound() {
  return (
    <main id="main" className="relative isolate flex min-h-[100svh] items-center overflow-hidden bg-white text-navy-900">
      {/* corner shapes */}
      <svg aria-hidden className="pointer-events-none absolute -left-10 -top-6 -z-10 w-[300px] sm:w-[430px]" viewBox="0 0 430 210">
        <path d="M0 0 H430 C390 70 320 60 250 92 C170 128 150 210 60 200 C30 196 10 186 0 178Z" fill="#E9EDFA" />
        <path d="M0 0 H310 C280 50 230 50 170 70 C100 94 80 150 0 150Z" fill="#1C2541" />
      </svg>
      <div aria-hidden className="pointer-events-none absolute -right-20 -top-24 -z-10 h-72 w-72 rounded-full bg-royal-50" />
      <svg aria-hidden className="pointer-events-none absolute -bottom-4 -left-6 -z-10 w-[200px] sm:w-[260px]" viewBox="0 0 260 110">
        <path d="M0 20 C60 0 130 30 160 110 H0Z" fill="#E9EDFA" />
        <path d="M0 50 C50 40 90 70 110 110 H0Z" fill="#1C2541" />
      </svg>
      <svg aria-hidden className="pointer-events-none absolute -bottom-2 -right-4 -z-10 w-[260px] sm:w-[420px]" viewBox="0 0 420 130">
        <path d="M60 130 C130 60 260 70 420 0 V130Z" fill="#E9EDFA" />
        <path d="M200 130 C260 90 340 90 420 40 V130Z" fill="#1C2541" />
      </svg>

      {/* dot grids and soft circles */}
      <div aria-hidden className="pointer-events-none absolute left-[6%] top-[13%] -z-10 hidden h-12 w-28 bg-[radial-gradient(#1C2541_2px,transparent_2.5px)] [background-size:18px_18px] opacity-80 sm:block" />
      <div aria-hidden className="pointer-events-none absolute bottom-[16%] right-[3%] -z-10 hidden h-12 w-16 bg-[radial-gradient(#1C2541_2px,transparent_2.5px)] [background-size:16px_16px] opacity-70 lg:block" />
      <div aria-hidden className="pointer-events-none absolute right-[36%] top-[11%] -z-10 hidden h-11 w-11 rounded-full bg-royal-100/80 lg:block" />
      <div aria-hidden className="pointer-events-none absolute right-[3.5%] top-[44%] -z-10 hidden h-14 w-14 rounded-full bg-royal-100/80 lg:block" />

      <div className="container grid items-center gap-6 py-16 lg:grid-cols-[1fr_1fr] lg:gap-10">
        {/* Illustration */}
        <div className="order-2 mx-auto w-full max-w-[360px] sm:max-w-[460px] lg:order-1 lg:max-w-[600px]">
          <Image
            src={withBase("/illustrations/student-404.png")}
            alt="A confused student with a laptop, looking up at question marks"
            width={805}
            height={830}
            priority
            className="h-auto w-full mix-blend-multiply"
          />
        </div>

        {/* Message and the two ways out */}
        <div className="order-1 text-center lg:order-2">
          <p
            aria-hidden
            className="flex items-center justify-center font-display text-[104px] font-black leading-none tracking-tight text-[#131A2A] [text-shadow:0_8px_14px_rgba(28,37,65,0.18)] sm:text-[150px] lg:text-[176px]"
          >
            <span>4</span>
            <Magnifier />
            <span>4</span>
          </p>

          <h1 className="mt-6 font-display text-[28px] font-extrabold leading-tight text-navy-900 sm:text-[38px] lg:text-[42px]">
            <span className="text-[#D0161E]">Oops!</span> Looks like you&rsquo;ve <br className="hidden sm:block" />
            missed a question.
          </h1>
          <p className="mx-auto mt-4 max-w-[30rem] text-[16px] leading-relaxed text-navy-500 sm:text-[18px]">
            The page you&rsquo;re looking for might have been moved, deleted, or doesn&rsquo;t exist.
          </p>
          <div aria-hidden className="mx-auto mt-5 h-0.5 w-28 rounded-full bg-navy-100" />

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-4">
            <Link
              href="/dashboard"
              className="inline-flex h-14 w-full max-w-[260px] items-center justify-center gap-3 rounded-full bg-accent-400 px-8 text-[16px] font-semibold text-white shadow-[0_14px_30px_-14px_rgba(28,37,65,0.8)] transition hover:bg-accent-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500 focus-visible:ring-offset-2"
            >
              <HouseIcon className="h-[22px] w-[22px]" /> Go to Dashboard
            </Link>
            <Link
              href="/contact"
              className="inline-flex h-14 w-full max-w-[260px] items-center justify-center gap-3 rounded-full border-2 border-accent-400 bg-white px-8 text-[16px] font-semibold text-navy-900 transition hover:bg-royal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-500"
            >
              <Mail className="h-5 w-5" /> Contact us
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
