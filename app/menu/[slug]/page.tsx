import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { FaqList, LandingHero, PrimaryCta, SecondaryCta, SectionHeading, StandaloneHeader } from "@/components/leads/LandingParts";
import { DishOrderButton } from "@/components/menu/DishOrderButton";
import { categoryId } from "@/lib/category-id";
import { getDishBySlug, slugOf } from "@/lib/menu-service";
import { breadcrumbJsonLd, businessFacts, dishJsonLd, dishSearchName, faqJsonLd, jsonLd, serviceAreaPhrase, type Faq } from "@/lib/seo";
import { naira, waLink } from "@/lib/whatsapp";
import { startingPriceOf } from "@/lib/starting-price";

/** Reads the live menu (prices change in /admin) and the coming-soon header. */
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const found = await getDishBySlug((await params).slug);
  if (!found) return { title: "Dish not found", robots: { index: false } };
  const { dish } = found;
  const f = businessFacts();
  const name = dishSearchName(dish.title);
  const start = startingPriceOf(dish);
  const price = `${start.from ? "from " : ""}${naira(start.price)}`;
  const description = `${name} from De-Foodies City Hub, ${price}${dish.unit ? ` per ${dish.unit.toLowerCase()}` : ""}. ${dish.description ? `${dish.description} ` : ""}Order online for delivery in ${f.city}, pay securely with Paystack.`;
  return {
    title: { absolute: `${name} Delivery in ${f.city}: ${price} | De-Foodies City Hub` },
    description: description.slice(0, 300),
    alternates: { canonical: `/menu/${dish.slug}` },
    openGraph: {
      title: `${name}, ${price} · De-Foodies City Hub`,
      description: description.slice(0, 200),
      url: `/menu/${dish.slug}`,
      ...(dish.imageUrl ? { images: [{ url: dish.imageUrl, alt: name }] } : {}),
    },
  };
}

export default async function DishPage({ params }: Params) {
  const found = await getDishBySlug((await params).slug);
  if (!found) notFound();
  const { dish, items, isBranchActive } = found;

  const bare = (await headers()).get("x-coming-soon") === "1";
  const f = businessFacts();
  const name = dishSearchName(dish.title);
  const start = startingPriceOf(dish);
  const price = start.price;
  const groups = (dish.modifierGroups ?? []).filter((g) => g.options.length > 0);
  const options = groups.flatMap((g) => g.options.map((o) => o.name));
  const orderable = dish.isAvailable && isBranchActive;
  const sameCategory = items.filter((i) => i.category.name === dish.category.name && i.id !== dish.id);
  const others = items.filter((i) => i.category.name !== dish.category.name).slice(0, 8);

  const faqs: Faq[] = [
    {
      q: `How much is ${name} at De-Foodies City Hub?`,
      a: `${dish.title} is ${start.from ? "from " : ""}${naira(price)}${dish.unit ? ` per ${dish.unit.toLowerCase()}` : ""}${groups.length ? ", before any extras you choose" : ""}. VAT (7.5%) and delivery are added at checkout, and you see the full total before you pay.`,
    },
    {
      q: `Do you deliver ${name} in ${f.city}?`,
      a: `Yes, to ${serviceAreaPhrase(f)}. The delivery fee is priced for your exact address when you search it at checkout, and you can track your order live until it arrives.`,
    },
    {
      q: "How do I pay?",
      a: "Online with Paystack: card, bank transfer or USSD. You enter your details in Paystack's secure window; we never see or store your card.",
    },
  ];

  const schema = [
    dishJsonLd({ ...dish, options }, f),
    faqJsonLd(faqs),
    breadcrumbJsonLd(
      [
        { name: "Menu", path: "/" },
        { name: dish.category.name, path: `/#${categoryId(dish.category.name)}` },
        { name, path: `/menu/${dish.slug}` },
      ],
      f
    ),
  ];

  const linkList = (list: typeof items) => (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {list.map((i) => (
        <li key={i.id}>
          <Link href={`/menu/${slugOf(i)}`} className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 transition-colors hover:bg-[var(--brand-surface-high)]" style={{ border: "1px solid var(--brand-outline-variant)" }}>
            <span className="font-semibold text-sm">{i.title}</span>
            <span className="text-sm font-bold tabular-nums whitespace-nowrap" style={{ color: "var(--brand-primary)" }}>
              {startingPriceOf(i).from ? "from " : ""}{naira(startingPriceOf(i).price)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(schema) }} />
      {bare && <StandaloneHeader />}

      <LandingHero
        eyebrow={`${dish.category.name} · Delivery in ${f.city}`}
        title={
          <>
            {dish.title} <span style={{ color: "var(--brand-primary)" }}>· {start.from ? "from " : ""}{naira(price)}</span>
          </>
        }
        intro={`${dish.description ? `${dish.description} ` : ""}Order ${name.toLowerCase()} from De-Foodies City Hub for delivery in ${serviceAreaPhrase(f)}. Pay online with Paystack and track your order live.`}>
        {bare ? (
          <PrimaryCta href={`/#${categoryId(dish.category.name)}`}>Pre-order {name}</PrimaryCta>
        ) : orderable ? (
          <DishOrderButton item={dish} label={`Add to cart · ${start.from ? "from " : ""}${naira(price)}`} />
        ) : (
          <span className="h-12 px-6 rounded-xl inline-flex items-center font-heading font-bold text-sm" style={{ border: "1px solid var(--brand-outline)" }}>
            Sold out today
          </span>
        )}
        {f.phone && (bare || orderable) && (
          <SecondaryCta href={waLink(f.phone, `Hi De-Foodies, I'd like to order ${dish.title}`)} external>
            Order on WhatsApp
          </SecondaryCta>
        )}
      </LandingHero>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-14" style={{ color: "var(--brand-on-surface)" }}>
        <nav aria-label="Breadcrumb" className="text-sm" style={{ color: "var(--brand-secondary-text)" }}>
          <Link href="/" className="underline underline-offset-4">
            Menu
          </Link>{" "}
          ›{" "}
          <Link href={`/#${categoryId(dish.category.name)}`} className="underline underline-offset-4">
            {dish.category.name}
          </Link>{" "}
          › <span aria-current="page">{name}</span>
        </nav>

        <div className="grid gap-8 md:grid-cols-2 items-start">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl" style={{ background: "var(--brand-surface-high)" }}>
            {dish.imageUrl ? (
              <Image src={dish.imageUrl} alt={`${dish.title} from De-Foodies City Hub`} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center font-heading font-black text-8xl" style={{ color: "var(--brand-surface-highest)" }} aria-hidden="true">
                {dish.title.charAt(0)}
              </span>
            )}
          </div>

          <div className="space-y-6">
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["Price", `${start.from ? "from " : ""}${naira(price)}${dish.unit ? ` / ${dish.unit.toLowerCase()}` : ""}`],
                ["Category", dish.category.name],
                ...(dish.prepTimeMinutes ? [["Ready in", `about ${dish.prepTimeMinutes} min`]] : []),
                ["Delivery", `${f.city}, priced at checkout`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-2xl p-4" style={{ background: "var(--brand-surface-high)" }}>
                  <dt className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--brand-secondary-text)" }}>
                    {k}
                  </dt>
                  <dd className="mt-1 font-heading font-bold">{v}</dd>
                </div>
              ))}
            </dl>

            {groups.length > 0 && (
              <section aria-labelledby="choices">
                <h2 id="choices" className="font-heading font-black text-xl">
                  Your choices
                </h2>
                <div className="mt-3 space-y-3">
                  {groups.map((g) => (
                    <div key={g.id}>
                      <p className="text-sm font-bold">
                        {g.name}
                        <span className="font-normal" style={{ color: "var(--brand-secondary-text)" }}>
                          {g.isRequired ? " · choose one" : " · optional"}
                        </span>
                      </p>
                      <p className="mt-1 text-sm" style={{ color: "var(--brand-secondary-text)" }}>
                        {g.options.map((o) => `${o.name}${Number(o.priceDelta) ? ` (+${naira(Number(o.priceDelta))})` : ""}`).join(", ")}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        <section aria-labelledby="dish-faq" className="max-w-3xl">
          <SectionHeading id="dish-faq" title={`${name}: questions, answered`} />
          <FaqList faqs={faqs} />
        </section>

        {sameCategory.length > 0 && (
          <section aria-labelledby="same">
            <SectionHeading id="same" title={`More ${dish.category.name.toLowerCase()}`} />
            {linkList(sameCategory)}
          </section>
        )}
        {others.length > 0 && (
          <section aria-labelledby="others">
            <SectionHeading id="others" title="Also on the menu" />
            {linkList(others)}
          </section>
        )}
      </main>

      <SiteFooter />
    </>
  );
}
