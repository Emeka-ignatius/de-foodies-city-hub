/** Pure date rules for meal-prep delivery cycles (no DB), shared by the lifecycle and the billing job. */

/** The kitchen sees a subscription order this many hours before its delivery day. */
export const ORDER_LEAD_HOURS = 24;
/** A failed charge is retried on later runs until this many attempts have been made. */
export const MAX_CHARGE_ATTEMPTS = 3;

const HOUR = 3600_000;

export const stepDays = (weeksCovered: number) => Math.max(1, Math.round(weeksCovered)) * 7;

export function addDays(d: Date, days: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + days);
  return x;
}

/** After this moment the customer can no longer skip or change that delivery (and it gets charged). */
export const changeDeadline = (delivery: Date, cutoffHours: number) =>
  new Date(delivery.getTime() - cutoffHours * HOUR);

export const isChangeLocked = (delivery: Date, now: Date, cutoffHours: number) =>
  changeDeadline(delivery, cutoffHours).getTime() <= now.getTime();

/** First delivery at or after `from` (stepping by whole cycles) that is still outside the cutoff window. */
export function nextOpenDelivery(from: Date, weeksCovered: number, now: Date, cutoffHours: number): Date {
  let d = from;
  while (isChangeLocked(d, now, cutoffHours)) d = addDays(d, stepDays(weeksCovered));
  return d;
}
