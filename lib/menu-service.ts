import { db } from "./db";
import { BentoMenuItem } from "../components/bento/BentoCard";

export async function getPublicMenuCatalog(branchId?: string): Promise<{
  items: BentoMenuItem[];
  isBranchActive: boolean;
  branchName: string;
}> {
  try {
    // Check active branch status
    const branch = branchId
      ? await db.branch.findUnique({ where: { id: branchId } })
      : await db.branch.findFirst({ where: { isDefault: true } });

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
        branchItems: targetBranchId
          ? {
              where: { branchId: targetBranchId },
            }
          : undefined,
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (dbItems && dbItems.length > 0) {
      const items: BentoMenuItem[] = dbItems.map((item: any) => {
        const branchOverride = item.branchItems?.[0];
        const effectivePrice = branchOverride?.branchPriceOverride
          ? branchOverride.branchPriceOverride.toString()
          : item.basePrice.toString();

        const effectiveAvailable = branchOverride
          ? branchOverride.isAvailableAtBranch && item.isAvailable
          : item.isAvailable;

        return {
          id: item.id,
          title: item.title,
          description: item.description ?? "",
          basePrice: effectivePrice,
          imageUrl: item.imageUrl,
          isAvailable: effectiveAvailable,
          isFeatured: item.isFeatured,
          isCombo: item.isCombo,
          category: {
            name: item.category.name,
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

  // Graceful initial catalog fallback before DB seed
  const fallbackItems: BentoMenuItem[] = [
    {
      id: "seed-1",
      title: "Royal Smoky Jollof & Grilled Turkey Combo",
      description:
        "Authentic firewood smoky Jollof rice paired with spice-rubbed grilled turkey, fried plantain (dodo), and chilled zobo infusion.",
      basePrice: "8500.00",
      imageUrl: null,
      isAvailable: true,
      isFeatured: true,
      isCombo: true,
      category: { name: "Combos & Feasts", slug: "combos-feasts" },
      modifierGroups: [
        {
          id: "seed-grp-1",
          name: "Spice Level",
          isRequired: true,
          options: [
            { id: "seed-opt-1", name: "Mild Smoky", priceDelta: "0.00" },
            { id: "seed-opt-2", name: "Lagos Fiery Pepper", priceDelta: "500.00" },
          ],
        },
      ],
    },
    {
      id: "seed-2",
      title: "Chef's Signature Suya Platter",
      description:
        "Tender prime beef suya skewers spiced with Kano yaji, fresh onions, tomatoes, and spicy pepper dip.",
      basePrice: "6500.00",
      imageUrl: null,
      isAvailable: true,
      isFeatured: true,
      isCombo: false,
      category: { name: "Grills & Suya", slug: "grills-suya" },
    },
    {
      id: "seed-3",
      title: "Crispy Fried Chicken Wings (8pcs)",
      description:
        "Golden double-crunch wings tossed in your choice of honey garlic or spicy pepper sauce.",
      basePrice: "5000.00",
      imageUrl: null,
      isAvailable: true,
      isFeatured: false,
      isCombo: false,
      category: { name: "Starters & Wings", slug: "starters-wings" },
    },
    {
      id: "seed-4",
      title: "Abula Special (Amala & Gbegiri/Ewedu)",
      description:
        "Velvety black Amala served with traditional Gbegiri, Ewedu, assorted beef, and ponmo.",
      basePrice: "4800.00",
      imageUrl: null,
      isAvailable: false,
      isFeatured: false,
      isCombo: false,
      category: { name: "Swallows & Soups", slug: "swallows-soups" },
    },
  ];

  return {
    items: fallbackItems,
    isBranchActive: true,
    branchName: "De-Foodies City Hub",
  };
}
