import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { CateringRequest } from "@/components/leads/CateringRequest";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CrossLinks, FaqList, LandingHero, PrimaryCta, SecondaryCta, SectionHeading, StandaloneHeader, Steps } from "@/components/leads/LandingParts";
import { getPublicMenuCatalog } from "@/lib/menu-service";
import { breadcrumbJsonLd, businessFacts, cateringFaqs, faqJsonLd, jsonLd, serviceAreaPhrase, serviceJsonLd } from "@/lib/seo";
import { naira, waLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: { absolute: "Event Catering in Lagos: Party Jollof, Office Lunch & More | De-Foodies City Hub" },
  description:
    "Nigerian food catering in Lagos for weddings, birthdays, office lunches, corporate events and memorials. Jollof and fried rice, chicken, turkey, plantain and soups. Request a free quote.",
  alternates: { canonical: "/catering" },
  openGraph: {
    title: "Event catering in Lagos: party jollof, office lunch and more",
    description: "Weddings, birthdays, office lunches, memorials. Request a free quote on WhatsApp.",
    url: "/catering",
  },
};

/** Reads the coming-soon header and the live menu, so it renders per request. */
export const dynamic = "force-dynamic";

const EVENTS = [
  { title: "Weddings & engagements", text: "Party jollof, fried rice, proteins and sides for your guests, delivered to the venue." },
  { title: "Birthdays & house parties", text: "From a small family lunch to a full compound party." },
  { title: "Office lunches & meetings", text: "One plate per person: rice, protein and plantain, ready when your team breaks." },
  { title: "Corporate events", text: "Launches, trainings, end-of-year parties. Tell us the headcount and we quote the lot." },
  { title: "Wakes & memorials", text: "Plain, dependable food for the family and visitors, handled with care." },
  { title: "Family gatherings & church events", text: "Rice, proteins and big pots of soup cooked to order." },
];

const SAMPLE_MENUS = [
  { title: "Party plate", items: ["Jollof rice and fried rice", "Chicken or turkey", "Plantain (dodo)", "Salad"] },
  { title: "Office lunch", items: ["Rice & chicken combo, one per person", "Choice of jollof, fried or coconut rice", "Plantain"] },
  { title: "Family pot", items: ["Egusi, ogbono, afang or oha soup, cooked to order", "Stew and white rice", "Your choice of meat and fish"] },
];

const STEPS = [
  "Send your request with the event, date, number of guests and area.",
  "We message you on WhatsApp with a suggested menu and a full quote, delivery included.",
  "You confirm the menu and pay to book your date.",
  "We cook fresh on the day and deliver to your venue.",
];

/** "Jollof Rice (scoop)" → "Jollof Rice" for prose. */
const plain = (t: string) => t.replace(/\s*\(.*?\)\s*/g, "").trim();

export default async function CateringPage() {
  const bare = (await headers()).get("x-coming-soon") === "1";
  const f = businessFacts();
  const { items } = await getPublicMenuCatalog();

  // Price anchor from the real menu: the cheapest combo plate. Never an invented per-head price.
  const comboPrices = items.filter((i) => i.isCombo).map((i) => Number(i.basePrice)).filter((n) => n > 0);
  const fromPrice = comboPrices.length ? Math.min(...comboPrices) : undefined;

  const byCategory = new Map<string, string[]>();
  for (const it of items) {
    if (it.isCombo) continue;
    const names = byCategory.get(it.category.name) ?? [];
    const name = plain(it.title);
    if (!names.includes(name)) byCategory.set(it.category.name, [...names, name]);
  }
  const photos = items.filter((i) => i.imageUrl).sort((a, b) => Number(b.isCombo) - Number(a.isCombo)).slice(0, 4);

  const faqs = cateringFaqs(f, fromPrice);
  const where = serviceAreaPhrase(f);
  const waHref = f.whatsappUrl ? waLink(f.phone, "Hi De-Foodies! 👋 I'd like a catering quote for an event.") : "";

  const schema = [
    serviceJsonLd(
      {
        path: "/catering",
        name: "Nigerian event catering",
        serviceType: "Event catering",
        description: `Nigerian food catering in ${f.city} for weddings, birthdays, office lunches, corporate events, and wakes and memorials: jollof and fried rice, chicken, turkey, plantain, salad and soups cooked to order.`,
        offers: EVENTS.map((e) => `Catering for ${e.title.toLowerCase()}`),
      },
      f
    ),
    faqJsonLd(faqs),
    breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Catering", path: "/catering" }], f),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      {bare && <StandaloneHeader />}

      <LandingHero
        eyebrow={`Event catering · ${f.city}`}
        title={
          <>
            Nigerian food catering in {f.city}, <span style={{ color: "var(--brand-primary)" }}>for every kind of event.</span>
          </>
        }
        intro={`De-Foodies caters weddings, birthdays, office lunches, corporate events, and wakes and memorials in ${where}. Party jollof, fried rice, chicken, turkey, plantain, salad and soups cooked to order. Send your date and guest count and we reply on WhatsApp with a menu and a full quote.`}>
        <PrimaryCta href="#request">Request a quote</PrimaryCta>
        {waHref && (
          <SecondaryCta href={waHref} external>
            Chat on WhatsApp
          </SecondaryCta>
        )}
      </LandingHero>

      {photos.length >= 2 && (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 -mt-8 relative grid grid-cols-2 sm:grid-cols-4 gap-3" aria-hidden="true">
          {photos.map((p) => (
            <div key={p.id} className="relative aspect-[4/3] overflow-hidden rounded-2xl shadow-lg" style={{ background: "var(--brand-surface-high)" }}>
              <Image src={p.imageUrl!} alt="" fill sizes="(min-width: 640px) 25vw, 50vw" className="object-cover" />
            </div>
          ))}
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-16" style={{ color: "var(--brand-on-surface)" }}>
        <section aria-labelledby="events">
          <SectionHeading id="events" title="Events we cater" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {EVENTS.map((e) => (
              <li key={e.title} className="rounded-2xl p-5" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)" }}>
                <h3 className="font-heading font-black text-lg">{e.title}</h3>
                <p className="mt-2 text-sm sm:text-base leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
                  {e.text}
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="menu">
          <SectionHeading
            id="menu"
            title="What we can serve"
            sub={`Everything comes from our everyday kitchen menu${fromPrice ? `, where plates start from ${naira(fromPrice)}` : ""}. Your quote is built from these prices for your number of guests.`}
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[...byCategory.entries()].map(([cat, names]) => (
              <div key={cat} className="rounded-2xl p-5" style={{ background: "var(--brand-surface-high)" }}>
                <h3 className="font-heading font-black text-lg">{cat}</h3>
                <p className="mt-2 text-sm sm:text-base leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
                  {names.join(", ")}
                </p>
              </div>
            ))}
            <Link href="/soups" className="rounded-2xl p-5 block transition-opacity hover:opacity-90" style={{ background: "var(--brand-surface-high)" }}>
              <h3 className="font-heading font-black text-lg">Soups, cooked to order →</h3>
              <p className="mt-2 text-sm sm:text-base leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
                Egusi, ogbono, afang, oha and vegetable soup in big pots for your guests.
              </p>
            </Link>
          </div>
        </section>

        <section aria-labelledby="ideas">
          <SectionHeading id="ideas" title="Menu ideas to start from" sub="Mix and match. Tell us what you want in your request and we'll price it." />
          <div className="grid gap-4 sm:grid-cols-3">
            {SAMPLE_MENUS.map((m) => (
              <div key={m.title} className="theme-maroon rounded-2xl p-6" style={{ background: "var(--brand-bg)", color: "var(--brand-on-surface)" }}>
                <h3 className="font-heading font-black text-xl" style={{ color: "var(--brand-primary)" }}>
                  {m.title}
                </h3>
                <ul className="mt-3 space-y-1.5 text-sm sm:text-base">
                  {m.items.map((i) => (
                    <li key={i} className="flex gap-2">
                      <span aria-hidden="true" style={{ color: "var(--brand-primary)" }}>•</span>
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="how">
          <SectionHeading id="how" title="How catering works" />
          <Steps steps={STEPS} />
        </section>

        <div className="max-w-3xl">
          <CateringRequest id="request" areas={f.areas} businessWhatsApp={f.phone.replace(/\D/g, "")} />
        </div>

        <section aria-labelledby="catering-faq" className="max-w-3xl">
          <SectionHeading id="catering-faq" title="Catering questions, answered" />
          <FaqList faqs={faqs} />
        </section>

        <section aria-labelledby="more">
          <SectionHeading id="more" title="Also from De-Foodies" />
          <CrossLinks
            links={[
              { href: "/soups", title: "Made-to-order soups", text: "Egusi, ogbono, afang and oha, cooked at your home or delivered." },
              { href: "/", title: bare ? "Pre-order our menu" : "Order from the menu", text: "Everyday plates of jollof, fried rice, chicken, turkey and plantain." },
            ]}
          />
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
