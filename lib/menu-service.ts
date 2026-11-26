import { db } from "./db";
import { isOrderable } from "./branch-availability";
import { BentoMenuItem } from "../components/bento/BentoCard";
import { SEED_MENU } from "../constants/seed-menu";

export async function getPublicMenuCatalog(branchId?: string): Promise<{
  items: BentoMenuItem[];
  isBranchActive: boolean;
  branchName: string;
}> {
  try {
    // Check active branch status
    const branch = branchId
      ? await db.branch.findUnique({ where: { id: branchId } })
      : await db.branch.findFirst({ where: { isActive: true }, orderBy: { createdAt: "asc" } });

    const isBranchActive = branch?.isActive ?? true;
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
          title: item.title,
          description: item.description ?? "",
          basePrice: effectivePrice,
          imageUrl: item.imageUrl,
          isAvailable: effectiveAvailable,
          isFeatured: item.isFeatured ?? false,
          isCombo: item.isBentoCombo ?? item.isCombo ?? false,
          prepTimeMinutes: item.prepTimeMinutes ?? null,
          unit: item.unit ?? null,
          category: {
            name: item.category.title ?? item.category.name ?? "",
            slug: item.category.slug,
          },
          modifierGroups: item.modifierGroups.map((group: any) => ({
            id: group.id,
            name: group.name,
            isRequired: group.isRequired,
            options: group.options.map((opt: any) => ({
              id: opt.id,
              name: opt.name,
              priceDelta: opt.priceDelta.toString(),
            })),
          })),
        };
      });

      return { items, isBranchActive, branchName };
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
  };
}
