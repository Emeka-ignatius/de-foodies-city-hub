import { describe, expect, it } from "vitest";
import { isOpenAt, nextOpening, openStatus, whenText } from "../../lib/branch-hours";
import { activePause, hoursWithPause, siteStatus, statusCopy, takesOrders } from "../../lib/branch-pause";
import { planDelivery, type RoutableBranch } from "../../lib/branch-routing";

/** A Lagos wall-clock time (UTC+1) as an instant. December 2026: the 24th is a Thursday, the 25th a Friday. */
const lagos = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 1, mm));

const DAILY = { openDays: [0, 1, 2, 3, 4, 5, 6], opensAt: "10:00", closesAt: "20:00" };
const WEEKENDS = { openDays: [6, 0], opensAt: "10:00", closesAt: "20:00" };
const NOW = lagos(24, 12); // Thursday noon

const branch = (over: Record<string, unknown> = {}) => ({ ...DAILY, isActive: true, pauseMode: null, pausedUntil: null, pauseNote: null, ...over });

describe("a pause that still takes orders (LATER)", () => {
  const paused = branch({ pauseMode: "LATER", pausedUntil: lagos(25, 10), pauseNote: "We're resting today." });

  it("stops cooking now but takes orders for when it ends", () => {
    expect(isOpenAt(hoursWithPause(branch(), NOW), NOW)).toBe(true);
    const h = hoursWithPause(paused, NOW);
    expect(isOpenAt(h, NOW)).toBe(false);
    expect(takesOrders(paused, NOW)).toBe(true);
    expect(nextOpening(h, NOW)?.toISOString()).toBe(lagos(25, 10).toISOString());
    expect(openStatus(h, NOW).text).toBe("Opens tomorrow at 10am");
  });

  it("is open again the moment the pause ends, with nothing to switch back on", () => {
    expect(isOpenAt(hoursWithPause(paused, lagos(25, 10, 1)), lagos(25, 10, 1))).toBe(true);
    expect(activePause(paused, lagos(25, 10, 1))).toBeNull();
  });

  it("waits for the normal opening time when the pause ends while the kitchen is shut", () => {
    const early = branch({ pauseMode: "LATER", pausedUntil: lagos(25, 6) });
    expect(nextOpening(hoursWithPause(early, NOW), NOW)?.toISOString()).toBe(lagos(25, 10).toISOString());
    const weekend = branch({ ...WEEKENDS, pauseMode: "LATER", pausedUntil: lagos(25, 6) });
    expect(whenText(nextOpening(hoursWithPause(weekend, NOW), NOW)!, NOW)).toBe("Saturday at 10am");
  });

  it("a delivery is offered for later, from the paused kitchen", () => {
    const rb: RoutableBranch = { id: "main", name: "Main", hours: hoursWithPause(paused, NOW), km: 5, canCookNow: true, canCookLater: true };
    const plan = planDelivery([rb], NOW);
    expect(plan.now).toBeNull();
    expect(plan.later?.at.toISOString()).toBe(lagos(25, 10).toISOString());
  });

  it("without an end time it can't schedule anything, so it is ignored", () => {
    expect(activePause(branch({ pauseMode: "LATER", pausedUntil: null }), NOW)).toBeNull();
  });
});

describe("a full stop (STOP)", () => {
  it("takes no orders until it ends or is resumed", () => {
    const stopped = branch({ pauseMode: "STOP", pausedUntil: lagos(25, 10) });
    expect(takesOrders(stopped, NOW)).toBe(false);
    expect(takesOrders(stopped, lagos(25, 11))).toBe(true);
    expect(takesOrders(branch({ pauseMode: "STOP" }), lagos(30, 12))).toBe(false); // no end time: until resumed
  });

  it("a switched-off branch never takes orders", () => {
    expect(takesOrders(branch({ isActive: false }), NOW)).toBe(false);
  });
});

describe("what the whole site is doing", () => {
  it("is open when a kitchen is cooking", () => {
    expect(siteStatus([branch()], NOW)).toEqual({ kind: "open" });
  });

  it("reads closed when every branch is stopped, which used to read open", () => {
    const s = siteStatus([branch({ pauseMode: "STOP", pauseNote: "Back soon" }), branch({ isActive: false })], NOW);
    expect(s).toMatchObject({ kind: "stopped", at: null, note: "Back soon" });
  });

  it("says when it is back if the stop has an end", () => {
    const s = siteStatus([branch({ pauseMode: "STOP", pausedUntil: lagos(25, 10) })], NOW);
    expect(s).toMatchObject({ kind: "stopped", atText: "tomorrow at 10am" });
  });

  it("offers orders for later when every kitchen is paused (LATER)", () => {
    const s = siteStatus([branch({ pauseMode: "LATER", pausedUntil: lagos(25, 10), pauseNote: "We're resting today." }), branch({ ...WEEKENDS, pauseMode: "LATER", pausedUntil: lagos(25, 10) })], NOW);
    expect(s).toMatchObject({ kind: "later", atText: "tomorrow at 10am", note: "We're resting today." });
  });

  it("main stopped but the weekend kitchen is not: orders go to the weekend kitchen, later", () => {
    const s = siteStatus([branch({ pauseMode: "STOP" }), branch({ ...WEEKENDS })], NOW);
    expect(s).toMatchObject({ kind: "later", atText: "Saturday at 10am" });
  });

  it("closed by its hours is also 'later', never a dead end", () => {
    expect(siteStatus([branch()], lagos(24, 22))).toMatchObject({ kind: "later", atText: "tomorrow at 10am" });
  });

  it("no branches (unseeded) is open", () => {
    expect(siteStatus([], NOW)).toEqual({ kind: "open" });
  });

  it("has words for each state, and none when open", () => {
    expect(statusCopy({ kind: "open" })).toBeNull();
    expect(statusCopy({ kind: "later", at: "", atText: "tomorrow at 10am", note: "We're resting today." })?.body).toBe("We're resting today. Order now and we'll start cooking tomorrow at 10am.");
    expect(statusCopy({ kind: "stopped", at: null, atText: null, note: "" })?.body).toBe("You can still look around the menu.");
  });
});
