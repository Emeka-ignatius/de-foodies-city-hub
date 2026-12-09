import React from "react";
import Image from "next/image";
import Link from "next/link";
import type { Faq } from "@/lib/seo";

/**
 * Building blocks shared by the /soups and /catering landing pages. Server components: all text is in the HTML
 * that search engines and AI crawlers receive.
 */

/** Slim top bar for coming-soon mode, when the site navbar is hidden but these pages are live. */
export function StandaloneHeader() {
  return (
    <header className="theme-maroon" style={{ background: "var(--brand-bg)" }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link href="/" aria-label="De-Foodies City Hub home">
          <Image src="/assets/de-foodies-logo-trimmed.png" alt="De-Foodies City Hub" width={160} height={72} className="h-10 w-auto" priority />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2 text-sm font-semibold">
          <Link href="/soups" className="px-2 sm:px-3 py-2 rounded-lg" style={{ color: "var(--brand-on-surface)" }}>
            Soups
          </Link>
          <Link href="/catering" className="px-2 sm:px-3 py-2 rounded-lg" style={{ color: "var(--brand-on-surface)" }}>
            Catering
          </Link>
          <Link href="/" className="ml-1 h-10 px-3 sm:px-4 rounded-xl inline-flex items-center font-heading font-bold" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            Pre-order
          </Link>
        </nav>
      </div>
    </header>
  );
}

/** Maroon hero with the page's single H1 and a direct-answer intro (what answer engines quote). */
export function LandingHero({ eyebrow, title, intro, children }: { eyebrow: string; title: React.ReactNode; intro: string; children?: React.ReactNode }) {
  return (
    <section className="theme-maroon relative overflow-hidden" style={{ background: "var(--brand-bg)", color: "var(--brand-on-surface)" }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-[420px] w-[720px] rounded-full blur-[120px] opacity-30"
        style={{ background: "var(--brand-primary)" }}
      />
      <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <p className="text-xs font-bold uppercase tracking-[0.18em]" style={{ color: "var(--brand-primary)" }}>
          {eyebrow}
        </p>
        <h1 className="mt-4 font-heading font-black tracking-tight text-[2.2rem] leading-[1.05] sm:text-6xl max-w-4xl">{title}</h1>
        <p className="mt-5 max-w-2xl text-base sm:text-lg leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
          {intro}
        </p>
        {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
      </div>
    </section>
  );
}

export function PrimaryCta({ href, children, external }: { href: string; children: React.ReactNode; external?: boolean }) {
  const cls = "h-12 px-6 rounded-xl inline-flex items-center font-heading font-bold text-sm sm:text-base";
  const style = { background: "var(--brand-primary)", color: "var(--brand-on-primary)" };
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} style={style}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls} style={style}>
      {children}
    </Link>
  );
}

export function SecondaryCta({ href, children, external }: { href: string; children: React.ReactNode; external?: boolean }) {
  const cls = "h-12 px-6 rounded-xl inline-flex items-center font-heading font-bold text-sm sm:text-base";
  const style = { border: "1px solid var(--brand-outline)", color: "var(--brand-on-surface)" };
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} style={style}>
      {children}
    </a>
  ) : (
    <Link href={href} className={cls} style={style}>
      {children}
    </Link>
  );
}

export function SectionHeading({ id, title, sub }: { id?: string; title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <h2 id={id} className="font-heading font-black text-2xl sm:text-3xl tracking-tight" style={{ color: "var(--brand-on-surface)" }}>
        {title}
      </h2>
      {sub && (
        <p className="mt-2 max-w-2xl text-base" style={{ color: "var(--brand-secondary-text)" }}>
          {sub}
        </p>
      )}
    </div>
  );
}

export function Steps({ steps }: { steps: string[] }) {
  return (
    <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {steps.map((s, i) => (
        <li key={s} className="flex gap-3 rounded-2xl p-4" style={{ background: "var(--brand-surface-high)" }}>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }} aria-hidden="true">
            {i + 1}
          </span>
          <span className="leading-relaxed text-sm sm:text-base" style={{ color: "var(--brand-on-surface)" }}>
            {s}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="flex flex-col gap-3">
      {faqs.map(({ q, a }) => (
        <details key={q} className="group rounded-2xl p-5" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)" }}>
          <summary className="cursor-pointer list-none flex items-start justify-between gap-4">
            <h3 className="font-heading font-bold text-base sm:text-lg" style={{ color: "var(--brand-on-surface)" }}>
              {q}
            </h3>
            <span aria-hidden="true" className="mt-0.5 text-xl leading-none transition-transform group-open:rotate-45" style={{ color: "var(--brand-primary)" }}>
              +
            </span>
          </summary>
          <p className="mt-3 leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
            {a}
          </p>
        </details>
      ))}
    </div>
  );
}

/** "Also from De-Foodies" cross-links: internal links help Google find and rank each page. */
export function CrossLinks({ links }: { links: { href: string; title: string; text: string }[] }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {links.map((l) => (
        <Link key={l.href} href={l.href} className="rounded-2xl p-5 transition-colors hover:bg-[var(--brand-surface-high)]" style={{ border: "1px solid var(--brand-outline-variant)" }}>
          <p className="font-heading font-black text-lg" style={{ color: "var(--brand-on-surface)" }}>
            {l.title} <span aria-hidden="true">→</span>
          </p>
          <p className="mt-1 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
            {l.text}
          </p>
        </Link>
      ))}
    </div>
  );
}
