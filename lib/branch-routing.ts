import { isOpenAt, nextOpening, type BranchHours } from "./branch-hours";

/**
 * Which kitchen cooks a delivery. Pure (no database): the server loads the branches, works out the distances and
 * calls this, both when quoting the address and again when the order is placed, so the customer can't pick a
 * cheaper branch than the one we offered.
 *
 * The customer never chooses a branch for delivery. They get the nearest kitchen that is open and can cook the whole
 * cart. If a nearer kitchen is closed right now (Festac on a Wednesday), they're also offered "have it cooked there
 * when it opens", which costs less to deliver. "Today" is always the default.
 */

export interface RoutableBranch {
  id: string;
  name: string;
  hours: BranchHours;
  /** Road km from this kitchen to the customer; null when the branch isn't on the map yet */
  km: number | null;
  /** Every dish in the cart is available here right now (not switched off, not sold out today) */
  canCookNow: boolean;
  /** Every dish is on this branch's menu (today's sell-outs don't matter for a later day) */
  canCookLater: boolean;
}

export interface RouteStop {
  branchId: string;
  branchName: string;
  km: number;
}

export interface DeliveryPlan {
  /** Cook straight away here. Null when no kitchen that can cook the cart is open. */
  now: RouteStop | null;
  /** A nearer kitchen that is closed right now, and when it opens. Null when there's nothing better to offer. */
  later: (RouteStop & { at: Date }) | null;
}

/** A later option is only worth showing when it's clearly nearer (riders charge by distance). */
export const LATER_MIN_SAVING_KM = 2;

export function planDelivery(branches: RoutableBranch[], now: Date = new Date()): DeliveryPlan {
  const placed = branches.filter((b): b is RoutableBranch & { km: number } => b.km != null).sort((a, b) => a.km - b.km);
  const stop = (b: RoutableBranch & { km: number }): RouteStop => ({ branchId: b.id, branchName: b.name, km: b.km });

  const openNow = placed.find((b) => b.canCookNow && isOpenAt(b.hours, now)) ?? null;
  const nearest = placed.find((b) => b.canCookLater) ?? null;

  let later: DeliveryPlan["later"] = null;
  if (openNow && nearest && nearest.id !== openNow.id && openNow.km - nearest.km >= LATER_MIN_SAVING_KM) {
    const at = nextOpening(nearest.hours, now);
    if (at && at.getTime() > now.getTime()) later = { ...stop(nearest), at };
  }
  // Nothing open at all (late at night): offer the kitchen that opens soonest, nearest first on a tie, so the
  // customer can still order ahead.
  if (!openNow) {
    const soonest = placed
      .filter((b) => b.canCookLater)
      .map((b) => ({ b, at: nextOpening(b.hours, now) }))
      .filter((x): x is { b: RoutableBranch & { km: number }; at: Date } => !!x.at && x.at.getTime() > now.getTime())
      .sort((x, y) => x.at.getTime() - y.at.getTime() || x.b.km - y.b.km)[0];
    if (soonest) later = { ...stop(soonest.b), at: soonest.at };
  }
  return { now: openNow ? stop(openNow) : null, later };
}

/** The branch an order goes to, given what the customer chose. */
export function pickStop(plan: DeliveryPlan, when: "now" | "later" | undefined): { stop: RouteStop; at: Date | null } | null {
  if (when === "later" && plan.later) return { stop: plan.later, at: plan.later.at };
  if (plan.now) return { stop: plan.now, at: null };
  return null;
}
