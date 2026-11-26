/**
 * Loads the food menu (constants/seed-menu.ts) into the database. Safe to run again.
 *
 *   pnpm db:menu                 adds dishes that are missing; dishes already there keep their price and photo
 *   pnpm db:menu --hide-others   also switches off every dish that is not on the menu (nothing is deleted)
 *
 * Photos come from public/menu/<dish>.jpg and are attached to any dish that has none.
 */
import "dotenv/config";
import { existsSync } from "fs";
import path from "path";
import { db } from "../lib/db";
import { MENU_CATEGORY_LIST, SEED_MENU } from "../constants/seed-menu";

async function main() {
  const hideOthers = process.argv.includes("--hide-others");

  const categoryIds = new Map<string, string>();
  for (const c of MENU_CATEGORY_LIST) {
    const row = await db.category.upsert({
      where: { slug: c.slug },
      update: {},
      create: { slug: c.slug, title: c.name, displayOrder: c.order },
    });
    categoryIds.set(c.slug, row.id);
  }

  let added = 0;
  let photos = 0;
  for (const item of SEED_MENU) {
    const photo = existsSync(path.join(process.cwd(), "public", "menu", `${item.id}.jpg`)) ? `/menu/${item.id}.jpg` : null;
    const existing = await db.menuItem.findUnique({ where: { slug: item.id }, select: { id: true, imageUrl: true } });
    if (existing) {
      if (!existing.imageUrl && photo) {
        await db.menuItem.update({ where: { id: existing.id }, data: { imageUrl: photo } });
        photos++;
      }
      continue;
    }
    await db.menuItem.create({
      data: {
        id: item.id,
        slug: item.id,
        title: item.title,
        description: item.description || null,
        basePrice: item.basePrice,
        imageUrl: photo,
        categoryId: categoryIds.get(item.category.slug)!,
        isBentoCombo: item.isCombo,
        // A combo's "choose your rice / protein" lists are created with it, and edited in the admin afterwards.
        modifierGroups: {
          create: (item.modifierGroups ?? []).map((g) => ({
            id: g.id,
            name: g.name,
            isRequired: g.isRequired,
            minSelect: g.isRequired ? 1 : 0,
            maxSelect: 1,
            options: { create: g.options.map((o) => ({ id: o.id, name: o.name, priceDelta: o.priceDelta })) },
          })),
        },
      },
    });
    added++;
    if (photo) photos++;
  }

  let hidden = 0;
  if (hideOthers) {
    const res = await db.menuItem.updateMany({
      where: { slug: { notIn: SEED_MENU.map((i) => i.id) }, isAvailable: true },
      data: { isAvailable: false },
    });
    hidden = res.count;
  }

  console.log(`Menu loaded: ${added} dishes added, ${SEED_MENU.length - added} already there, ${photos} photos attached, ${hidden} other dishes hidden.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
