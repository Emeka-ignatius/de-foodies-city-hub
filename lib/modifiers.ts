export interface CatalogModifierGroup {
  id: string;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  options: { name: string; priceDelta: { toString(): string } | string | number; isAvailable: boolean }[];
}

export type ResolvedModifiers =
  | { ok: true; modifiers: { name: string; priceDelta: string }[] }
  | { ok: false; error: string };

/**
 * Turns what the browser says the customer picked into what the kitchen's menu actually offers.
 *
 * The browser only supplies option NAMES. Prices always come from the database: a client-supplied price
 * (e.g. "-3000") must never reach the total. Also enforces each group's required / min / max rules.
 */
export function resolveModifiers(
  dish: { title: string; modifierGroups: CatalogModifierGroup[] },
  selected: { name: string }[]
): ResolvedModifiers {
  const groups = dish.modifierGroups ?? [];
  const used = new Set<string>();
  const perGroup = new Map<string, number>();
  const modifiers: { name: string; priceDelta: string }[] = [];

  for (const pick of selected) {
    let found: { group: CatalogModifierGroup; option: CatalogModifierGroup["options"][number] } | null = null;
    for (const group of groups) {
      const option = group.options.find((o) => o.name === pick.name && !used.has(`${group.id}::${o.name}`));
      if (option) {
        found = { group, option };
        break;
      }
    }
    if (!found) {
      return { ok: false, error: `"${pick.name}" is no longer an option for ${dish.title}. Please re-add it to your cart.` };
    }
    if (!found.option.isAvailable) {
      return { ok: false, error: `"${pick.name}" isn't available right now for ${dish.title}.` };
    }
    used.add(`${found.group.id}::${found.option.name}`);
    perGroup.set(found.group.id, (perGroup.get(found.group.id) ?? 0) + 1);
    modifiers.push({ name: found.option.name, priceDelta: found.option.priceDelta.toString() });
  }

  for (const group of groups) {
    const count = perGroup.get(group.id) ?? 0;
    const min = group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
    if (count < min) {
      return { ok: false, error: `${dish.title}: please choose ${min === 1 ? "an option" : `at least ${min} options`} for “${group.name}”.` };
    }
    if (count > group.maxSelect) {
      return { ok: false, error: `${dish.title}: you can choose at most ${group.maxSelect} for “${group.name}”.` };
    }
  }

  return { ok: true, modifiers };
}
