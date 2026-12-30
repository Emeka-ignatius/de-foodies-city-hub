import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { MadeToOrderRequest } from "@/components/preorder/MadeToOrderRequest";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { CrossLinks, FaqList, LandingHero, PrimaryCta, SecondaryCta, SectionHeading, StandaloneHeader, Steps } from "@/components/leads/LandingParts";
import { breadcrumbJsonLd, businessFacts, faqJsonLd, jsonLd, serviceAreaPhrase, serviceJsonLd, DISH_GROUPS, MADE_TO_ORDER, MADE_TO_ORDER_STEPS, madeToOrderFaqs } from "@/lib/seo";
import { waLink } from "@/lib/whatsapp";

export const metadata: Metadata = {
  title: { absolute: "Egusi & Ogbono Soup, Stew and Chicken, Made to Order in Lagos | De-Foodies City Hub" },
  description:
    "Nigerian soups, stews and chicken cooked fresh to order in Lagos: egusi, ogbono, afang, oha, tomato stew, ofada stew and stew and chicken. See a costed market list before you pay, then we cook at your home or deliver.",
  alternates: { canonical: "/soups" },
  openGraph: {
    title: "Soups, stews and chicken in Lagos, cooked to order",
    description: "See a costed market list before you pay. We cook at your home, or at ours and deliver.",
    url: "/soups",
  },
};

/** Reads the coming-soon header and ?soup=, so it renders per request. */
export const dynamic = "force-dynamic";

const TWO_WAYS = [
  {
    title: "We cook at your home",
    text: "We come to your kitchen with the fresh ingredients and cook it there. Good for big pots, family gatherings and anyone who likes to watch it done right.",
  },
  {
    title: "We cook at ours and deliver",
    text: "We cook at our kitchen, package it and bring it to your door, ready to eat or to keep in the freezer for the week.",
  },
];

export default async function SoupsPage({ searchParams }: { searchParams: Promise<{ soup?: string; dish?: string }> }) {
  const bare = (await headers()).get("x-coming-soon") === "1";
  const { soup, dish } = await searchParams;
  // /soups?soup=egusi (links already shared) and /soups?dish=tomato-stew both choose the dish for them.
  const initialDish = MADE_TO_ORDER.find((d) => d.slug === (soup ?? dish))?.name ?? "";

  const f = businessFacts();
  const faqs = madeToOrderFaqs(f);
  const where = serviceAreaPhrase(f);
  const waHref = f.whatsappUrl ? waLink(f.phone, "Hi De-Foodies! 👋 I'd like to ask about something made to order.") : "";

  const schema = [
    serviceJsonLd(
      {
        path: "/soups",
        name: "Made-to-order Nigerian soups, stews and chicken",
        serviceType: "Nigerian soup, stew and chicken cooking and delivery",
        description: `Egusi, ogbono, afang, oha and vegetable soup, tomato and ofada stew, and stew and chicken cooked fresh to order in ${f.city}, at the customer's home or at our kitchen with delivery. Priced from a costed market list (ingredients plus service charge).`,
        offers: MADE_TO_ORDER.map((d) => d.name),
      },
      f
    ),
    faqJsonLd(faqs),
    breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Made to order", path: "/soups" }], f),
  ];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      {bare && <StandaloneHeader />}

      <LandingHero
        eyebrow={`Made to order · ${f.city}`}
        title={
          <>
            Soups, stews &amp; chicken in {f.city},{" "}
            <span style={{ color: "var(--brand-primary)" }}>cooked fresh to order.</span>
          </>
        }
        intro={`De-Foodies cooks Nigerian soups, stews and chicken to order in ${where}. Tell us what you'd like and how many people it's for, and we send you a costed market list. You pay only once you've agreed to it, then we buy everything fresh and cook it at your home or at our kitchen and deliver.`}>
        <PrimaryCta href="#request">Request a dish</PrimaryCta>
        {waHref && (
          <SecondaryCta href={waHref} external>
            Ask on WhatsApp
          </SecondaryCta>
        )}
      </LandingHero>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-14 space-y-16" style={{ color: "var(--brand-on-surface)" }}>
        {DISH_GROUPS.map((g) => (
          <section key={g.id} aria-labelledby={`${g.id}-list`}>
            <SectionHeading
              id={`${g.id}-list`}
              title={g.title === "Chicken" ? "Chicken we cook" : `${g.title} we cook`}
              sub={g.id === "soup" ? `${g.sub} Don't see yours? Choose "Something else" in the form and tell us which one.` : g.sub}
            />
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {MADE_TO_ORDER.filter((d) => d.group === g.id).map((d) => (
                <li key={d.slug} id={d.slug} className="scroll-mt-20 flex flex-col rounded-2xl p-5" style={{ background: "var(--brand-surface)", border: "1px solid var(--brand-outline-variant)" }}>
                  <h3 className="font-heading font-black text-xl">{d.name}</h3>
                  <p className="mt-2 flex-1 text-sm sm:text-base leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
                    {d.blurb}
                  </p>
                  <Link href={`/soups?soup=${d.slug}#request`} className="mt-4 text-sm font-bold underline underline-offset-4" style={{ color: "var(--brand-primary)" }}>
                    Request {d.name.replace(/ Soup$/, "")}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}

        <section aria-labelledby="two-ways">
          <SectionHeading id="two-ways" title="Two ways to get it" />
          <div className="grid gap-4 sm:grid-cols-2">
            {TWO_WAYS.map((w) => (
              <div key={w.title} className="rounded-2xl p-6" style={{ background: "var(--brand-surface-high)" }}>
                <h3 className="font-heading font-black text-lg">{w.title}</h3>
                <p className="mt-2 leading-relaxed" style={{ color: "var(--brand-secondary-text)" }}>
                  {w.text}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="how">
          <SectionHeading
            id="how"
            title="How it works"
            sub="Pricing is simple: the cost of the ingredients plus our service charge, shown on your market list before you pay. Transport or delivery is added where it applies."
          />
          <Steps steps={MADE_TO_ORDER_STEPS} />
        </section>

        <div className="max-w-3xl">
          <MadeToOrderRequest id="request" areas={f.areas} businessWhatsApp={f.phone.replace(/\D/g, "")} variant="form" initialDish={initialDish} key={initialDish} />
        </div>

        <section aria-labelledby="soup-faq" className="max-w-3xl">
          <SectionHeading id="soup-faq" title="Made-to-order questions, answered" />
          <FaqList faqs={faqs} />
        </section>

        <section aria-labelledby="more">
          <SectionHeading id="more" title="Also from De-Foodies" />
          <CrossLinks
            links={[
              { href: "/catering", title: "Event catering", text: "Jollof, fried rice, chicken, turkey and soups for weddings, birthdays, office lunches and memorials." },
              { href: "/", title: bare ? "Pre-order our menu" : "Order from the menu", text: "Jollof, fried and coconut rice, stir-fry spaghetti, chicken, turkey and plantain, with prices in naira." },
            ]}
          />
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
