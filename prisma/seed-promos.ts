/**
 * Adds the launch content for the homepage (docs/promo-and-seasonal-spec.csv, C-01 and C-02): three promo slides and
 * the Christmas 2026 season, using your real dishes, their photos and the FOODIESFAM code.
 *
 *   pnpm db:promos          → shows what it would add (changes nothing)
 *   pnpm db:promos --save   → adds it
 *
 * Runs only while there are no slides and no seasons yet, so it can never duplicate or overwrite your own.
 * Everything can be edited afterwards in Admin → Promos & seasonal.
 */
import "dotenv/config";
import { db } from "../lib/db";

const find = (dishes: { id: string; title: string; imageUrl: string | null }[], title: string) =>
  dishes.find((d) => d.title.trim().toLowerCase() === title.toLowerCase());

async function main() {
  const save = process.argv.includes("--save");
  const [slides, seasons] = await Promise.all([db.promoSlide.count(), db.season.count()]);
  if (slides > 0 || seasons > 0) {
    console.log(`There are already ${slides} slide(s) and ${seasons} season(s). Nothing to do: edit them in Admin → Promos & seasonal.`);
    return;
  }

  const dishes = await db.menuItem.findMany({ select: { id: true, title: true, imageUrl: true } });
  const categories = await db.category.findMany({ orderBy: { displayOrder: "asc" }, select: { title: true } });
  const code = await db.promoCode.findUnique({ where: { code: "FOODIESFAM" }, select: { id: true } });

  const jollof = find(dishes, "Jollof Cember");
  const spaghetti = find(dishes, "Spaghetti Combo");
  const combos = categories.find((c) => c.title.toLowerCase() === "combos")?.title ?? categories[0]?.title ?? null;
  const warn = (m: string) => console.log(`  ! ${m}`);

  console.log("Slides:");
  console.log(`  1. Maroon: "₦3,000 plate for ₦2,500", code FOODIESFAM${code ? "" : " (not found: the slide will have no code)"}`);
  console.log(`  2. Blush: "Jollof Cember", adds the dish${jollof ? "" : " (dish not found: the button will go to the menu instead)"}`);
  console.log(`  3. Gold: "Festac, it's your weekend", Saturdays and Sundays only`);
  if (!code) warn("Create FOODIESFAM in Admin → Marketing → Promo codes, then link it to slide 1.");

  const seasonDishes = ["Jollof Cember", "Turkey Rice Feast", "Coconut Rice Combo", "Christmas party tray"]
    .map((t) => ({ t, d: find(dishes, t) }))
    .filter(({ t, d }) => (d ? true : (warn(`"${t}" isn't on the menu, so it's left out of the season.`), false)));
  console.log(`Season "Christmas 2026": ${seasonDishes.map((x) => x.t).join(", ")}, until 6 Jan 2027, hides by itself after.`);

  if (!save) {
    console.log("\nNothing saved. Run again with --save to add it.");
    return;
  }

  await db.promoSlide.createMany({
    data: [
      {
        sortOrder: 1,
        theme: "MAROON",
        tag: "PROMO CODE · LIVE",
        headline: "₦3,000 plate for",
        highlight: "₦2,500",
        body: "₦500 off any food order of ₦3,000 or more.",
        promoCodeId: code?.id ?? null,
        ctaLabel: "Order now",
        ctaType: combos ? "CATEGORY" : "URL",
        ctaTarget: combos ?? "/",
        showEndDate: true,
        imageUrl: jollof?.imageUrl ?? null,
      },
      {
        sortOrder: 2,
        theme: "BLUSH",
        tag: "NEW ON THE MENU",
        headline: "Jollof Cember",
        body: "Hot jollof with dodo, beef and two eggs.",
        ctaLabel: "Add to Cart +",
        ctaType: jollof ? "DISH" : "URL",
        ctaTarget: jollof?.id ?? "/",
        imageUrl: jollof?.imageUrl ?? null,
      },
      {
        sortOrder: 3,
        theme: "GOLD",
        tag: "WEEKEND DELIVERY",
        headline: "Festac, it's your weekend",
        body: "We deliver to Festac every Saturday and Sunday.",
        ctaLabel: "Plan my order",
        ctaType: combos ? "CATEGORY" : "URL",
        ctaTarget: combos ?? "/",
        weekdays: [0, 6],
        imageUrl: spaghetti?.imageUrl ?? null,
      },
    ],
  });

  await db.season.create({
    data: {
      name: "Christmas 2026",
      title: "Christmas specials",
      chipLabel: "Christmas",
      badgeLabel: "CHRISTMAS",
      bentoTag: "CHRISTMAS · PRE-ORDER",
      bentoTitle: "Christmas party trays",
      bentoText: "Jollof, proteins and sides for the whole family. Pre-order for your party.",
      bentoCtaLabel: "See Christmas menu",
      bentoImageUrl: jollof?.imageUrl ?? null,
      endsAt: new Date("2027-01-06T23:59:59.999+01:00"),
      autoHideAtEnd: true,
      isActive: true,
      dishes: { create: seasonDishes.map(({ d }, n) => ({ menuItemId: d!.id, sortOrder: n + 1 })) },
    },
  });
  console.log("\nAdded. Check the homepage, then fine-tune in Admin → Promos & seasonal.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
