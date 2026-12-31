import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { SecondaryCta, PrimaryCta } from "@/components/leads/LandingParts";
import { hoursText } from "@/lib/branch-hours";
import { db } from "@/lib/db";
import { BRAND, businessFacts, serviceAreaPhrase } from "@/lib/seo";
import { waLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: "Contact Us",
  description: `Contact ${BRAND.name}: message us on WhatsApp or email about an order, a made-to-order request or catering, and see our kitchen hours and delivery areas in Lagos.`,
  alternates: { canonical: "/contact" },
};

// Contact details come from env vars and kitchen hours from the database, so render on request.
export const dynamic = "force-dynamic";

/** Kitchen name, address and hours. If the database can't be reached the page still works without them. */
async function kitchens(): Promise<{ id: string; name: string; address: string; hours: string }[]> {
  try {
    const rows = await db.branch.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true, address: true, openDays: true, opensAt: true, closesAt: true },
    });
    return rows.map((b) => ({ id: b.id, name: b.name, address: b.address, hours: hoursText(b) }));
  } catch {
    return [];
  }
}

export default async function ContactPage() {
  const f = businessFacts();
  const list = await kitchens();
  const card = { background: "var(--brand-surface)", border: "1px solid var(--glass-border)" };
  const muted = { color: "var(--brand-secondary-text)" };

  return (
    <>
      <main className="max-w-3xl mx-auto px-5 lg:px-8 py-12" style={{ color: "var(--brand-on-surface)" }}>
        <h1 className="font-heading font-black text-3xl sm:text-4xl tracking-tight">Contact {BRAND.shortName}</h1>
        <p className="mt-3 text-base" style={muted}>
          Questions about an order, a made-to-order request or catering? WhatsApp is the fastest way to reach us.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          {f.whatsappUrl && (
            <PrimaryCta href={waLink(f.phone, "Hi De-Foodies, I have a question.")} external>
              Chat on WhatsApp
            </PrimaryCta>
          )}
          {f.email && (
            <SecondaryCta href={`mailto:${f.email}`} external>
              Email us
            </SecondaryCta>
          )}
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {f.phone && (
            <div className="rounded-2xl p-5" style={card}>
              <h2 className="font-heading font-bold text-lg">WhatsApp</h2>
              <p className="mt-1" style={muted}>
                <a href={f.whatsappUrl} className="underline underline-offset-4">{f.phone}</a>
              </p>
            </div>
          )}
          {f.email && (
            <div className="rounded-2xl p-5" style={card}>
              <h2 className="font-heading font-bold text-lg">Email</h2>
              <p className="mt-1" style={muted}>
                <a href={`mailto:${f.email}`} className="underline underline-offset-4">{f.email}</a>
              </p>
              <p className="mt-1 text-sm" style={muted}>Also for privacy and data requests.</p>
            </div>
          )}
          <div className="rounded-2xl p-5" style={card}>
            <h2 className="font-heading font-bold text-lg">Where we deliver</h2>
            <p className="mt-1" style={muted}>
              {serviceAreaPhrase(f)}. Enter your address at checkout to confirm we cover it.
            </p>
          </div>
          {f.streetAddress && (
            <div className="rounded-2xl p-5" style={card}>
              <h2 className="font-heading font-bold text-lg">Address</h2>
              <p className="mt-1" style={muted}>{f.streetAddress}</p>
            </div>
          )}
        </div>

        {list.length > 0 && (
          <section className="mt-10" aria-labelledby="kitchens">
            <h2 id="kitchens" className="font-heading font-black text-2xl tracking-tight">Kitchens and hours</h2>
            <ul className="mt-4 flex flex-col gap-3">
              {list.map((b) => (
                <li key={b.id} className="rounded-2xl p-5" style={card}>
                  <p className="font-heading font-bold">{b.name}</p>
                  <p className="text-sm mt-0.5" style={muted}>{b.address}</p>
                  <p className="text-sm mt-1" style={muted}>Cooks {b.hours}</p>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm" style={muted}>Times are Lagos time. A kitchen can rest for a day; checkout always shows whether it is cooking now or later.</p>
          </section>
        )}

        <section className="mt-10" aria-labelledby="help">
          <h2 id="help" className="font-heading font-black text-2xl tracking-tight">Before you message</h2>
          <ul className="mt-3 space-y-2 list-disc pl-5" style={muted}>
            <li>
              Delivery times, payment and refunds are answered on the{" "}
              <Link href="/faq" className="underline underline-offset-4">FAQ page</Link>.
            </li>
            <li>
              Track an order from the <Link href="/orders" className="underline underline-offset-4">orders page</Link>.
            </li>
            <li>
              Soups, stews and chicken for a set day: use the{" "}
              <Link href="/soups" className="underline underline-offset-4">made-to-order page</Link>. Events: see{" "}
              <Link href="/catering" className="underline underline-offset-4">catering</Link>.
            </li>
            <li>
              Our <Link href="/terms" className="underline underline-offset-4">Terms</Link> and{" "}
              <Link href="/privacy-policy" className="underline underline-offset-4">Privacy Policy</Link>.
            </li>
          </ul>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
