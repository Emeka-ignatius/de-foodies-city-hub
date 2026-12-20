/**
 * How long food takes. Everything is cooked after the customer orders (we don't hold stock), so every place that
 * mentions timing reads from here and the promise is the same on the menu, cart, checkout, emails and tracking.
 * Change the two numbers and the wording follows.
 */

export const PREP_MIN_MINUTES = 45;
export const PREP_MAX_MINUTES = 60;

/** "45–60 mins" */
export const PREP_RANGE = `${PREP_MIN_MINUTES}–${PREP_MAX_MINUTES} mins`;

/** The line shown on the menu, cart and checkout. */
export const PREP_LINE = `Cooked fresh after you order · ready in ${PREP_RANGE}`;

/**
 * What is left of the 45–60 window, given the minutes since the order was placed. `max` never goes below 5 so a
 * slightly late order reads "almost ready" rather than a countdown into the past.
 */
export function prepWindowLeft(elapsedMinutes: number): { min: number; max: number; almostReady: boolean } {
  const elapsed = Math.max(0, elapsedMinutes);
  const max = PREP_MAX_MINUTES - elapsed;
  return {
    min: Math.max(0, Math.round(PREP_MIN_MINUTES - elapsed)),
    max: Math.max(5, Math.round(max)),
    almostReady: max <= 0,
  };
}

/** "45–60 mins" at the start, shrinking to "12–27 mins", then "under 10 mins", then "almost ready". */
export function prepWindowText(elapsedMinutes: number): string {
  const w = prepWindowLeft(elapsedMinutes);
  if (w.almostReady) return "almost ready";
  if (w.min <= 0) return `under ${w.max} mins`;
  return `${w.min}–${w.max} mins`;
}

/** The kitchen's clock starts at payment, or at the scheduled time for an order the customer asked to have later. */
export function cookFrom(paidAt: Date, scheduledFor: Date | null | undefined): Date {
  return scheduledFor && scheduledFor.getTime() > paidAt.getTime() ? scheduledFor : paidAt;
}
