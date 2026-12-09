import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { businessFacts, faqJsonLd, faqs, jsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "FAQ: Nigerian Food Delivery in Lagos",
  description:
    "Answers about De-Foodies City Hub: delivery areas in Lagos, the menu and prices, egusi and ogbono soup requests, Paystack payment, live order tracking, catering and meal plans.",
  alternates: { canonical: "/faq" },
};

// Areas and the WhatsApp number come from env vars, so render on request rather than at build time.
export const dynamic = "force-dynamic";

/**
 * Answer Engine Optimisation page: each question is phrased the way people ask Google, ChatGPT or a voice assistant,
 * and each answer leads with the direct answer. The same list feeds the FAQPage schema and /llms.txt.
 */
export default function FaqPage() {
  const f = businessFacts();
  const list = faqs(f);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(faqJsonLd(list)) }} />
      <main className="max-w-3xl mx-auto px-5 lg:px-8 py-12" style={{ color: "var(--brand-on-surface)" }}>
        <h1 className="font-heading font-black text-3xl sm:text-4xl tracking-tight">Questions about ordering from De-Foodies</h1>
        <p className="mt-3 text-base" style={{ color: "var(--brand-secondary-text)" }}>
          Nigerian food delivery in {f.city}. Can&apos;t find your answer?{" "}
          {f.whatsappUrl ? (
            <a href={f.whatsappUrl} className="font-semibold underline underline-offset-4" style={{ color: "var(--brand-primary)" }}>
              Message us on WhatsApp
            </a>
          ) : (
            "Message us on WhatsApp"
          )}
          .
        </p>

        <div className="mt-8 flex flex-col gap-3">
          {list.map(({ q, a }) => (
            <details key={q} className="group rounded-2xl p-5" style={{ background: "var(--brand-surface)", border: "1px solid var(--glass-border)" }}>
              <summary className="cursor-pointer list-none flex items-start justify-between gap-4 font-heading font-bold text-lg">
                <h2 className="text-lg">{q}</h2>
                <span aria-hidden="true" className="mt-1 transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>{a}</p>
            </details>
          ))}
        </div>

        <Link
          href="/"
          className="mt-10 h-12 px-6 rounded-xl inline-flex items-center font-heading font-bold"
          style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
          See the menu and order
        </Link>
      </main>
      <SiteFooter />
    </>
  );
}
