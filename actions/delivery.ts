"use server";

import { headers } from "next/headers";
import { guard, UserFacingError } from "../lib/action-result";
import { DELIVERY_FEE_NAIRA } from "../lib/pricing";
import { businessFacts } from "../lib/seo";
import { hoursText, whenText } from "../lib/branch-hours";
import { db } from "../lib/db";
import {
  AddressLookupError,
  type CourierChoice,
  geocodeAddress,
  isLiveDeliveryPricing,
  deliveryChoices,
  deliveryPlan,
  signFlatPass,
  signPoint,
  verifyLocation,
} from "../lib/delivery-pricing";

export type AddressSearchResult =
  /** Google found the address: pick one (usually just one), then get its fee with quoteDeliveryAction */
  | { status: "found"; options: { label: string; token: string }[] }
  /** Search isn't available right now: order at the standard fee with this pass */
  | { status: "flat"; token: string; feeNaira: number };

// Google bills every search, so one visitor can't search endlessly. Kept in memory: a rough brake, not a wall.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_SEARCHES = 15;
const searches = new Map<string, number[]>();

async function allowSearch(): Promise<boolean> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "local").split(",")[0].trim();
  const now = Date.now();
  const recent = (searches.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= MAX_SEARCHES) return false;
  recent.push(now);
  searches.set(ip, recent);
  if (searches.size > 5000) searches.delete(searches.keys().next().value!);
  return true;
}

/**
 * Called only when the customer presses Search on a full address: never while typing. One Google request, or none
 * when the same address was searched recently.
 */
export async function searchDeliveryAddressAction(query: string) {
  return guard<AddressSearchResult>(async () => {
    const q = (query ?? "").trim().replace(/\s+/g, " ");
    if (q.length < 8) throw new UserFacingError("Type your full address (house number, street and area), then search.");
    if (q.length > 200) throw new UserFacingError("That address is too long. Keep it to the street, area and a landmark.");

    if (!isLiveDeliveryPricing()) return { status: "flat", token: signFlatPass(), feeNaira: DELIVERY_FEE_NAIRA };
    try {
      // Cached addresses (memory, then database) are answered without Google and don't count towards the limit.
      const found = await geocodeAddress(q, {
        city: businessFacts().city,
        beforeGoogle: async () => {
          if (!(await allowSearch())) throw new UserFacingError("Too many searches. Please wait a few minutes, or message us on WhatsApp.");
        },
      });
      return { status: "found", options: found.map((p) => ({ label: p.label, token: signPoint(p) })) };
    } catch (err) {
      if (err instanceof UserFacingError) throw err;
      if (err instanceof AddressLookupError && err.kind === "not_found") throw new UserFacingError(err.message);
      // Google is down or misconfigured: don't lose the order over it.
      return { status: "flat", token: signFlatPass(), feeNaira: DELIVERY_FEE_NAIRA };
    }
  });
}

/** One kitchen that could cook this order, and what delivery from it costs. */
export interface RouteOption {
  branchName: string;
  km: number | null;
  /** Ways to deliver from this kitchen, cheapest first. Empty = the standard fee. */
  choices: CourierChoice[];
  /** Later options only: when that kitchen starts cooking (ISO) and the same in words ("Saturday at 10am") */
  at: string | null;
  atText: string | null;
  /** That kitchen's days and hours, e.g. "Sat & Sun, 10am–8pm" */
  hoursText: string | null;
}

export interface DeliveryQuoteResult {
  label: string;
  /** Ways to deliver to this address, cheapest first. Empty = the standard fee applies (feeNaira). */
  choices: CourierChoice[];
  /** The standard fee, used only when choices is empty */
  feeNaira: number;
  /** Rough road distance from the kitchen, for the customer's information */
  km: number | null;
  /**
   * Set when the cart was sent: the kitchen that would cook it now, and a nearer one that's closed (cook it when it
   * opens). `choices`/`km` above describe `now`, or `later` when nothing is open.
   */
  routes?: { now: RouteOption | null; later: RouteOption | null };
}

const MAX_CART_LINES = 60;

/**
 * Delivery prices to the address the customer picked: Chowdeck and our own rider. Chowdeck quotes are free.
 * With the cart's dish ids it also works out which kitchen cooks it (nearest open branch that has every dish).
 */
export async function quoteDeliveryAction(token: string, menuItemIds?: string[]) {
  return guard<DeliveryQuoteResult>(async () => {
    const loc = verifyLocation(token);
    if (!loc) throw new UserFacingError("Your address search has expired. Please search again.");
    if (loc === "flat") return { label: "", choices: [], feeNaira: DELIVERY_FEE_NAIRA, km: null };
    const ids = Array.isArray(menuItemIds) ? menuItemIds.filter((x) => typeof x === "string" && x.length < 64).slice(0, MAX_CART_LINES) : null;
    const live = isLiveDeliveryPricing();

    if (ids) {
      try {
        const now = new Date();
        const plan = await deliveryPlan(loc, ids, now);
        const option = async (stop: { branchId: string; branchName: string; km: number }, at: Date | null): Promise<RouteOption> => {
          const priced = live ? await deliveryChoices(loc, { branchId: stop.branchId }).catch(() => null) : null;
          const b = await db.branch.findUnique({ where: { id: stop.branchId }, select: { openDays: true, opensAt: true, closesAt: true } });
          return {
            branchName: stop.branchName,
            km: priced?.km ?? stop.km,
            choices: priced?.choices ?? [],
            at: at?.toISOString() ?? null,
            atText: at ? whenText(at, now) : null,
            hoursText: b ? hoursText(b) : null,
          };
        };
        const [nowOpt, laterOpt] = await Promise.all([plan.now ? option(plan.now, null) : null, plan.later ? option(plan.later, plan.later.at) : null]);
        if (nowOpt || laterOpt) {
          const main = (nowOpt ?? laterOpt)!;
          return { label: loc.label, choices: main.choices, feeNaira: DELIVERY_FEE_NAIRA, km: main.km, routes: { now: nowOpt, later: laterOpt } };
        }
      } catch (err) {
        console.error("[delivery] Routing the quote failed, quoting from the main kitchen:", err);
      }
    }

    if (!live) return { label: loc.label, choices: [], feeNaira: DELIVERY_FEE_NAIRA, km: null };
    try {
      const { choices, km } = await deliveryChoices(loc);
      return { label: loc.label, choices, feeNaira: DELIVERY_FEE_NAIRA, km };
    } catch {
      return { label: loc.label, choices: [], feeNaira: DELIVERY_FEE_NAIRA, km: null };
    }
  });
}
