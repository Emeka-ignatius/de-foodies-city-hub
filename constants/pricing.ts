/** Plain numbers shared by the server (lib/pricing.ts) and browser components. No imports, so safe client-side. */

/** Standard delivery fee: used when an address can't be priced by Chowdeck, and on orders from before Chowdeck. */
export const DELIVERY_FEE_NAIRA = 1500;
export const TAX_RATE = 0.075;

// ───────────────────────────── takeaway packs ─────────────────────────────

/** A takeaway pack for a meal (combos, spaghetti plates), and the one shared pack for loose items in an order. */
export const TAKEAWAY_PACK_NAIRA = 400;
/** The small container a salad goes in. */
export const SALAD_PACK_NAIRA = 200;

/**
 * Pack charge for ONE portion of a dish:
 * - a number: that dish comes in its own pack(s), charged per portion (0 = needs no pack at all);
 * - null: a loose item (rice by the scoop, proteins, plantain, stew) that shares the order's single pack.
 *
 * `packFee` set on the dish in the admin always wins. Otherwise: salad ₦200, the Turkey Rice Feast ₦600 (its pack
 * plus the salad container), combos and spaghetti plates ₦400, and everything else is loose.
 */
export function dishPack(d: { slug?: string | null; categorySlug?: string | null; isCombo?: boolean | null; packFee?: number | null }): number | null {
  if (d.packFee != null) return d.packFee;
  if (d.slug === "salad") return SALAD_PACK_NAIRA;
  if (d.slug === "combo-turkey-feast") return TAKEAWAY_PACK_NAIRA + SALAD_PACK_NAIRA;
  if (d.isCombo || d.categorySlug === "combos" || d.categorySlug === "spaghetti") return TAKEAWAY_PACK_NAIRA;
  return null;
}

/**
 * What an order pays for packs: each dish's own packs × quantity, plus ONE ₦400 pack if there's anything loose.
 * Dine-in eats at the table, so it pays nothing. `pack` undefined (an old cart) counts as loose.
 */
export function packCharge(lines: { pack?: number | null; quantity: number }[], fulfillmentType: string): number {
  if (fulfillmentType === "DINE_IN" || lines.length === 0) return 0;
  const own = lines.reduce((sum, l) => sum + (l.pack != null && l.pack > 0 ? l.pack * l.quantity : 0), 0);
  const shared = lines.some((l) => l.pack == null) ? TAKEAWAY_PACK_NAIRA : 0;
  return own + shared;
}
