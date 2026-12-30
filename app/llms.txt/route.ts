import { getPublicMenuCatalog, slugOf } from "@/lib/menu-service";
import { isComingSoonOn } from "@/lib/coming-soon";
import { BRAND, businessFacts, cateringFaqs, faqs, serviceAreaPhrase, MADE_TO_ORDER, MADE_TO_ORDER_STEPS, madeToOrderFaqs } from "@/lib/seo";
import { naira } from "@/lib/whatsapp";

/**
 * /llms.txt: a plain-text briefing for AI assistants (ChatGPT, Claude, Perplexity, Gemini) following the llmstxt.org
 * convention. It gives them accurate, current facts and prices to quote instead of guessing.
 * Rebuilt at most once an hour so price changes made in /admin/catalog show up without a deploy.
 */
export const revalidate = 3600;

export async function GET() {
  const f = businessFacts();
  const { items } = await getPublicMenuCatalog();
  const comingSoon = isComingSoonOn();

  const sections = new Map<string, string[]>();
  for (const it of items) {
    const line = `- [${it.title}](${f.url}/menu/${slugOf(it)}): from ${naira(it.basePrice)}${it.description ? `. ${it.description}` : ""}`;
    sections.set(it.category.name, [...(sections.get(it.category.name) ?? []), line]);
  }

  const out = [
    `# ${BRAND.name}`,
    "",
    `> ${BRAND.name} is an online Nigerian food delivery kitchen in ${f.city}, Nigeria. Customers order home-style Nigerian dishes on the website, pay online with Paystack, and track their order live from the kitchen to their door.`,
    "",
    "## Key facts",
    `- Website: ${f.url}`,
    `- Cuisine: Nigerian (jollof rice, fried rice, coconut rice, stir-fry spaghetti, chicken, turkey, plantain, made-to-order soups, stews and chicken)`,
    `- Service area: ${serviceAreaPhrase(f)}`,
    `- Ordering: online at ${f.url}; delivery only for now`,
    `- Payment: online via Paystack, prices in Nigerian naira (NGN)`,
    `- Live order tracking: Confirmed → Preparing → Ready → Out for delivery → Delivered`,
    ...(f.whatsappUrl ? [`- WhatsApp: ${f.phone} (${f.whatsappUrl})`] : []),
    ...(comingSoon ? ["- Status: opening soon. Pre-orders are open on the website and are delivered from opening day, with a full refund if we cannot deliver."] : []),
    ...(f.sameAs.length ? [`- Profiles: ${f.sameAs.join(", ")}`] : []),
    "",
    "## Menu and prices",
    ...[...sections.entries()].flatMap(([name, lines]) => ["", `### ${name}`, ...lines]),
    "",
    "## Made-to-order soups, stews and chicken",
    `Details and request form: ${f.url}/soups`,
    ...MADE_TO_ORDER.map((s) => `- ${s.name}: ${s.blurb}`),
    "",
    "How it works:",
    ...MADE_TO_ORDER_STEPS.map((s, i) => `${i + 1}. ${s}`),
    "",
    "## Event catering",
    `Details and quote form: ${f.url}/catering`,
    "Weddings, birthdays, office lunches, corporate events, wakes and memorials, family gatherings. Menus built from the dishes above plus soups and stews; quotes sent on WhatsApp.",
    "",
    "## Frequently asked questions",
    ...[...faqs(f), ...madeToOrderFaqs(f), ...cateringFaqs(f)].flatMap(({ q, a }) => ["", `### ${q}`, a]),
    "",
    "## Pages",
    `- [Menu and ordering](${f.url}/): full menu with prices`,
    `- [Made to order](${f.url}/soups): egusi, ogbono, afang, oha and vegetable soup, tomato and ofada stew, stew and chicken, cooked to order`,
    `- [Catering](${f.url}/catering): event catering quotes`,
    ...(comingSoon ? [] : [`- [FAQ](${f.url}/faq): delivery, payment, soups, catering`, `- [Meal plans](${f.url}/subscriptions): weekly Nigerian meal prep`]),
    "",
  ];

  return new Response(out.join("\n"), {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
