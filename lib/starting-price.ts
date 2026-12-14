export interface PriceOption {
  priceDelta: string | number;
  /** Options that are switched off can't be picked, so they never set the price */
  isAvailable?: boolean;
}

export interface PriceGroup {
  /** Must pick one (e.g. which rice, which chicken). Optional extras don't change the starting price. */
  required: boolean;
  options: PriceOption[];
}

/**
 * The price to show on a dish that has choices ("from ₦3,000").
 *
 * It is the base price plus the CHEAPEST option of every required group, which is what the customer pays if they pick
 * the cheapest of everything. That is normally the base price itself (the cheapest option has a ₦0 difference), but it is
 * worked out here rather than assumed, so a menu edit can never make the card promise a price nobody can actually get.
 * `from` is true when the price depends on what the customer picks.
 */
export function startingPrice(base: number | string, groups: PriceGroup[] = []): { price: number; from: boolean } {
  const b = Number(base);
  let price = b;
  let from = false;
  for (const g of groups) {
    if (!g.required) continue;
    const deltas = g.options.filter((o) => o.isAvailable !== false).map((o) => Number(o.priceDelta));
    if (deltas.length === 0) continue;
    const cheapest = Math.min(...deltas);
    price += cheapest;
    if (deltas.some((d) => d !== cheapest)) from = true; // the choice changes the price
  }
  if (price !== b) from = true;
  return { price: Math.round(price * 100) / 100, from };
}

/** For a dish in the menu's own shape (BentoMenuItem) */
export function startingPriceOf(item: { basePrice: string; modifierGroups?: { isRequired: boolean; options: { priceDelta: string; isAvailable?: boolean }[] }[] }) {
  return startingPrice(item.basePrice, (item.modifierGroups ?? []).map((g) => ({ required: g.isRequired, options: g.options })));
}
