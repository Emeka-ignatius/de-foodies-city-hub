import type { ReactNode } from "react";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/SiteFooter";

export interface LegalSection {
  id: string;
  title: string;
  body: ReactNode;
}

/** Shared shell for the plain-text legal pages (privacy policy, terms): same width and styling as the FAQ page. */
export function LegalPage({ title, updated, intro, sections }: { title: string; updated: string; intro: ReactNode; sections: LegalSection[] }) {
  return (
    <>
      <main className="max-w-3xl mx-auto px-5 lg:px-8 py-12" style={{ color: "var(--brand-on-surface)" }}>
        <h1 className="font-heading font-black text-3xl sm:text-4xl tracking-tight">{title}</h1>
        <p className="mt-2 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
          Last updated {updated}
        </p>
        <div className="mt-4 leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
          {intro}
        </div>

        <div className="mt-8 flex flex-col gap-8">
          {sections.map((s) => (
            <section key={s.id} aria-labelledby={s.id}>
              <h2 id={s.id} className="font-heading font-bold text-xl">
                {s.title}
              </h2>
              <div className="mt-2 space-y-3 leading-relaxed legal-body" style={{ color: "var(--brand-secondary-text)" }}>
                {s.body}
              </div>
            </section>
          ))}
        </div>

        <p className="mt-10 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
          See also our{" "}
          <Link href="/privacy-policy" className="underline underline-offset-4">Privacy Policy</Link>,{" "}
          <Link href="/terms" className="underline underline-offset-4">Terms and Conditions</Link> and{" "}
          <Link href="/contact" className="underline underline-offset-4">Contact page</Link>.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}

/** A bulleted list that matches the page text (Tailwind's reset removes default bullets). */
export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc pl-5 space-y-1.5">
      {items.map((it, i) => (
        <li key={i}>{it}</li>
      ))}
    </ul>
  );
}
