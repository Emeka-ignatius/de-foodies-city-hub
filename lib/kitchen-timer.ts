import { PREP_MAX_MINUTES } from "./prep-time";

/** Warn the kitchen this many minutes before the promised time. */
export const KITCHEN_WARN_MINUTES = 10;
/** A paid order nobody has started after this long gets flagged. */
export const START_WITHIN_MINUTES = 5;

export type KitchenClock = "waiting" | "start-now" | "cooking" | "soon" | "late" | "done";

/**
 * Where an order stands against the promise the customer was given: ready within PREP_MAX_MINUTES of paying.
 * The cooking clock starts when someone taps Preparing, but the deadline doesn't move: the customer is already waiting.
 */
export function kitchenClock(o: { status: string; paidAt: string; preparingAt?: string | null }, now: number) {
  const paid = new Date(o.paidAt).getTime();
  const due = paid + PREP_MAX_MINUTES * 60_000;
  const leftMs = due - now;
  const cookingMs = o.preparingAt ? now - new Date(o.preparingAt).getTime() : null;
  const waitingMs = now - paid;
  let clock: KitchenClock;
  if (o.status !== "CONFIRMED" && o.status !== "PREPARING") clock = "done";
  else if (leftMs <= 0) clock = "late";
  else if (leftMs <= KITCHEN_WARN_MINUTES * 60_000) clock = "soon";
  else if (o.status === "CONFIRMED") clock = waitingMs >= START_WITHIN_MINUTES * 60_000 ? "start-now" : "waiting";
  else clock = "cooking";
  return { clock, dueAt: due, leftMs, cookingMs, waitingMs };
}

/** "12:05", or "-3:10" once late */
export function mmss(ms: number): string {
  const neg = ms < 0;
  const s = Math.floor(Math.abs(ms) / 1000);
  return `${neg ? "-" : ""}${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
