import { db } from "./db";
import { isOrderable } from "./branch-availability";
import { siteStatus, takesOrders, type SiteStatus } from "./branch-pause";
import { BentoMenuItem } from "../components/bento/BentoCard";
import { SEED_MENU } from "../constants/seed-menu";

/** Fallback items have no slug of their own: use one made from the title. */
export const slugOf = (i: { slug?: string; title: string }) => i.slug || i.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** One dish for its /menu/<slug> page, plus the rest of the menu (for "more dishes" links). Null if not on the menu. */
export async function getDishBySlug(slug: string) {
  const catalog = await getPublicMenuCatalog();
  const dish = catalog.items.find((i) => slugOf(i) === slug);
  return dish ? { dish: { ...dish, slug: slugOf(dish) }, ...catalog } : null;
}

export async function getPublicMenuCatalog(branchId?: string): Promise<{
  items: BentoMenuItem[];
  /** False only when no branch takes orders at all (all paused or switched off). Closed-by-hours still orders, for later. */
  isBranchActive: boolean;
  branchName: string;
  /** Open, not cooking right now (orders are cooked later), or not taking orders */
  status: SiteStatus;
}> {
  try {
    // The site's state comes from every branch together (paused, stopped, closed by hours). With none taking orders
    // there is no branch to show, so fall back to the main one: the menu must read "closed", never "open" just
    // because nothing was found.
    const now = new Date();
    let status: SiteStatus = { kind: "open" };
    let branch;
    if (branchId) {
      branch = await db.branch.findUnique({ where: { id: branchId } });
    } else {
      const rows = await db.branch.findMany({ orderBy: { createdAt: "asc" } });
      status = siteStatus(rows, now);
      branch = rows.find((b) => takesOrders(b, now)) ?? rows[0] ?? null;
    }

    const isBranchActive = branchId ? (branch?.isActive ?? true) : status.kind !== "stopped";
    const branchName = branch?.name ?? "De-Foodies City Hub";
    const targetBranchId = branch?.id;

    // Query active items from DB
    const dbItems = await db.menuItem.findMany({
      where: {
        isAvailable: true,
      },
      include: {
        category: true,
        modifierGroups: {
          include: {
            options: true,
          },
        },
        branchAvailability: targetBranchId
          ? {
              where: { branchId: targetBranchId },
            }
          : undefined,
      },
      orderBy: [{ category: { displayOrder: "asc" } }, { title: "asc" }],
    });

    if (dbItems && dbItems.length > 0) {
      const items: BentoMenuItem[] = dbItems.map((item: any) => {
        const branchOverride = item.branchAvailability?.[0];
        const effectivePrice = branchOverride?.branchPriceOverride
          ? branchOverride.branchPriceOverride.toString()
          : item.basePrice.toString();

        // Branch switch + "sold out today" + the dish's global switch, via the one shared rule.
        const effectiveAvailable = isOrderable(item.isAvailable, branchOverride);

        return {
          id: item.id,
          slug: item.slug,
          title: item.title,
          description: item.description ?? "",
          basePrice: effectivePrice,
          imageUrl: item.imageUrl,
          isAvailable: effectiveAvailable,
          isFeatured: item.isFeatured ?? false,
          isCombo: item.isBentoCombo ?? item.isCombo ?? false,
          prepTimeMinutes: item.prepTimeMinutes ?? null,
          packFee: item.packFee ?? null,
          unit: item.unit ?? null,
          category: {
            name: item.category.title ?? item.category.name ?? "",
            slug: item.category.slug,
          },
          modifierGroups: item.modifierGroups.map((group: any) => ({
            id: group.id,
            name: group.name,
            isRequired: group.isRequired,
            // An option that's switched off can't be ordered (the server refuses it), so it must not be offered or set the price
            options: group.options.filter((opt: any) => opt.isAvailable !== false).map((opt: any) => ({
              id: opt.id,
              name: opt.name,
              priceDelta: opt.priceDelta.toString(),
            })),
          })),
        };
      });

      return { items, isBranchActive, branchName, status };
    }
  } catch (error) {
    // Database unreachable during build or unseeded — gracefully fall back
    console.warn("[getPublicMenuCatalog] DB fallback active:", error);
  }

  // Graceful initial catalog fallback before DB seed (adhering strictly to 01-home-menu-browse.md)
  const fallbackItems = SEED_MENU;

  return {
    items: fallbackItems,
    isBranchActive: true,
    branchName: "De-Foodies City Hub",
    status: { kind: "open" },
  };
}
