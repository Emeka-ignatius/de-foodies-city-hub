import "dotenv/config";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { db } from "../lib/db";
import { SEED_MENU } from "../constants/seed-menu";

const BRANCH_ID = "br_1";

async function main() {
  if (process.env.NODE_ENV === "production") {
    // The demo menu and @defoodies.test logins must never reach a real database.
    throw new Error("db:seed is for development only. For a real database run: pnpm db:bootstrap");
  }

  // Staff logins are created with this password, so it must be set (and not guessable) before anything is written.
  const password = process.env.SEED_STAFF_PASSWORD;
  if (!password || password.length < 12) {
    throw new Error("Set SEED_STAFF_PASSWORD (at least 12 characters) before running db:seed.");
  }
  // Not a local database? Then the seed only runs when you've said so on purpose. (The address is never printed.)
  let dbHost = "";
  try {
    dbHost = new URL(process.env.DATABASE_URL ?? "").hostname;
  } catch {
    /* unreadable address: treated as not local */
  }
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(dbHost) && process.env.SEED_CONFIRM_NOT_LIVE !== "yes") {
    throw new Error("DATABASE_URL doesn't point at this computer. If this is NOT your live database, set SEED_CONFIRM_NOT_LIVE=yes to continue.");
  }

  const branch = await db.branch.upsert({
    where: { id: BRANCH_ID },
    update: {},
    create: {
      id: BRANCH_ID,
      name: "De-Foodies City Hub — Victoria Island",
      address: "123 Ahmadu Bello Way, Victoria Island, Lagos",
      phone: "+2348000000000",
      isActive: true,
    },
  });

  // A starter set of dine-in tables so dine-in works out of the box. Admins manage these at /admin/tables.
  await db.diningTable.createMany({
    data: Array.from({ length: 6 }, (_, i) => ({ branchId: branch.id, label: `Table ${i + 1}`, seats: 4, sortOrder: i })),
    skipDuplicates: true,
  });

  const categories = new Map<string, string>();
  for (const item of SEED_MENU) {
    if (categories.has(item.category.slug)) continue;
    const cat = await db.category.upsert({
      where: { slug: item.category.slug },
      update: { title: item.category.name },
      create: { title: item.category.name, slug: item.category.slug },
    });
    categories.set(item.category.slug, cat.id);
  }

  for (const item of SEED_MENU) {
    const data = {
      title: item.title,
      description: item.description ?? null,
      basePrice: item.basePrice,
      imageUrl: item.imageUrl ?? null,
      isBentoCombo: item.isCombo ?? false,
      isAvailable: item.isAvailable,
      prepTimeMinutes: item.prepTimeMinutes ?? 20,
      categoryId: categories.get(item.category.slug)!,
    };
    await db.menuItem.upsert({
      where: { id: item.id },
      update: data,
      create: { id: item.id, slug: item.id, ...data },
    });

    await db.branchMenuItem.upsert({
      where: {
        branchId_menuItemId: { branchId: branch.id, menuItemId: item.id },
      },
      update: {},
      create: { branchId: branch.id, menuItemId: item.id },
    });

    for (const group of item.modifierGroups ?? []) {
      await db.modifierGroup.upsert({
        where: { id: group.id },
        update: { name: group.name, isRequired: group.isRequired },
        create: {
          id: group.id,
          name: group.name,
          isRequired: group.isRequired,
          minSelect: group.isRequired ? 1 : 0,
          maxSelect: 1,
          menuItemId: item.id,
        },
      });
      for (const opt of group.options) {
        await db.modifierOption.upsert({
          where: { id: opt.id },
          update: { name: opt.name, priceDelta: opt.priceDelta },
          create: {
            id: opt.id,
            name: opt.name,
            priceDelta: opt.priceDelta,
            modifierGroupId: group.id,
          },
        });
      }
    }
  }

  // Staff accounts for local/dev testing, all using SEED_STAFF_PASSWORD (checked at the top).
  const hash = await bcrypt.hash(password, 12);
  const staff: { email: string; name: string; role: Role }[] = [
    {
      email: "admin@defoodies.test",
      name: "System Admin",
      role: Role.SYSTEM_ADMIN,
    },
    {
      email: "kitchen@defoodies.test",
      name: "Kitchen Staff",
      role: Role.KITCHEN_STAFF,
    },
    {
      email: "rider@defoodies.test",
      name: "Delivery Agent",
      role: Role.DELIVERY_AGENT,
    },
  ];
  for (const s of staff) {
    await db.user.upsert({
      where: { email: s.email },
      update: { role: s.role },
      create: { ...s, password: hash },
    });
  }

  console.log(
    `Seeded ${SEED_MENU.length} menu items, branch ${branch.name}, ${staff.length} staff accounts.`,
  );
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
