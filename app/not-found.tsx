import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { businessFacts } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false },
};

/** Friendly 404: a hungry visitor who lands on a dead link is one tap from the menu. */
export default function NotFound() {
  const f = businessFacts();
  const button = "h-12 px-6 rounded-xl inline-flex items-center justify-center font-heading font-bold";

  return (
    <>
      <main className="max-w-xl mx-auto px-5 lg:px-8 py-20 text-center" style={{ color: "var(--brand-on-surface)" }}>
        <p className="font-heading font-black text-6xl tracking-tight" style={{ color: "var(--brand-primary)" }}>
          404
        </p>
        <h1 className="mt-4 font-heading font-black text-3xl sm:text-4xl tracking-tight">This plate isn&apos;t on our menu</h1>
        <p className="mt-3 text-base" style={{ color: "var(--brand-secondary-text)" }}>
          The page you were looking for has moved or never existed. Let&apos;s get you back to something delicious.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
          <Link href="/menu" className={button} style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            See the menu
          </Link>
          <Link
            href="/"
            className={button}
            style={{ background: "var(--brand-surface)", color: "var(--brand-on-surface)", border: "1px solid var(--glass-border)" }}>
            Back to home
          </Link>
        </div>

        {f.whatsappUrl && (
          <p className="mt-8 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
            Need a hand?{" "}
            <a href={f.whatsappUrl} className="font-semibold underline underline-offset-4" style={{ color: "var(--brand-primary)" }}>
              Message us on WhatsApp
            </a>
          </p>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
