import { describe, expect, it } from "vitest";
import { daysText, hoursText, isOpenAt, nextOpening, openStatus, whenText, type BranchHours } from "../../lib/branch-hours";
import { planDelivery, pickStop, type RoutableBranch } from "../../lib/branch-routing";
import { cookFrom } from "../../lib/prep-time";
import { orderUpdateMessage } from "../../lib/whatsapp";
import { BranchInputSchema } from "../../lib/branch-admin-service";

/** A Lagos wall-clock time (UTC+1) as an instant. December 2026: the 16th is a Wednesday, the 19th a Saturday. */
const lagos = (day: number, hh: number, mm = 0) => new Date(Date.UTC(2026, 11, day, hh - 1, mm));

const WEEKENDS: BranchHours = { openDays: [6, 0], opensAt: "10:00", closesAt: "20:00" };
const DAILY: BranchHours = { openDays: [0, 1, 2, 3, 4, 5, 6], opensAt: "09:00", closesAt: "22:00" };

describe("branch opening hours (Lagos time)", () => {
  it("knows when a weekend-only kitchen is open", () => {
    expect(isOpenAt(WEEKENDS, lagos(16, 12))).toBe(false); // Wednesday
    expect(isOpenAt(WEEKENDS, lagos(19, 9, 59))).toBe(false); // Saturday, before opening
    expect(isOpenAt(WEEKENDS, lagos(19, 10))).toBe(true);
    expect(isOpenAt(WEEKENDS, lagos(19, 19, 59))).toBe(true);
    expect(isOpenAt(WEEKENDS, lagos(19, 20))).toBe(false); // last orders at 8pm
  });

  it("finds the next opening and says it in plain words", () => {
    const wed = lagos(16, 12);
    const next = nextOpening(WEEKENDS, wed)!;
    expect(next.toISOString()).toBe(lagos(19, 10).toISOString());
    expect(whenText(next, wed)).toBe("Saturday at 10am");
    expect(whenText(nextOpening(WEEKENDS, lagos(19, 21))!, lagos(19, 21))).toBe("tomorrow at 10am");
    expect(whenText(nextOpening(WEEKENDS, lagos(19, 8))!, lagos(19, 8))).toBe("today at 10am");
    // Late Friday night in Lagos is already Friday 22:30 UTC: still "tomorrow", not "today"
    expect(whenText(nextOpening(WEEKENDS, lagos(18, 23, 30))!, lagos(18, 23, 30))).toBe("tomorrow at 10am");
  });

  it("treats no times as all day, and missing days as every day", () => {
    const allDay: BranchHours = { openDays: [1, 2, 3, 4, 5], opensAt: null, closesAt: null };
    expect(isOpenAt(allDay, lagos(16, 3))).toBe(true);
    expect(isOpenAt(allDay, lagos(19, 12))).toBe(false);
    expect(isOpenAt({ openDays: undefined as unknown as number[], opensAt: null, closesAt: null }, lagos(19, 12))).toBe(true);
    expect(openStatus({ openDays: [], opensAt: null, closesAt: null }, lagos(19, 12))).toEqual({ open: false, text: "Closed", next: null });
  });

  it("writes days and hours the way people say them", () => {
    expect(daysText([6, 0])).toBe("Sat & Sun");
    expect(daysText([1, 2, 3, 4, 5])).toBe("Mon–Fri");
    expect(daysText([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(daysText([1, 3])).toBe("Mon, Wed");
    expect(hoursText(WEEKENDS)).toBe("Sat & Sun, 10am–8pm");
    expect(hoursText({ openDays: [0, 1, 2, 3, 4, 5, 6], opensAt: null, closesAt: null })).toBe("Every day");
    expect(openStatus(WEEKENDS, lagos(16, 12)).text).toBe("Opens Saturday at 10am");
  });
});

describe("which kitchen cooks a delivery", () => {
  const branch = (over: Partial<RoutableBranch>): RoutableBranch => ({ id: "x", name: "X", hours: DAILY, km: 10, canCookNow: true, canCookLater: true, ...over });
  const main = branch({ id: "main", name: "Main", km: 18 });
  const festac = branch({ id: "festac", name: "Festac", km: 3, hours: WEEKENDS });

  it("on a weekday, cooks at the main kitchen and offers the nearer weekend kitchen for Saturday", () => {
    const plan = planDelivery([main, festac], lagos(16, 12));
    expect(plan.now?.branchId).toBe("main");
    expect(plan.later?.branchId).toBe("festac");
    expect(plan.later?.at.toISOString()).toBe(lagos(19, 10).toISOString());
    expect(pickStop(plan, "now")?.stop.branchId).toBe("main");
    expect(pickStop(plan, "later")).toMatchObject({ stop: { branchId: "festac" }, at: lagos(19, 10) });
  });

  it("on the weekend, the nearer kitchen just cooks it now", () => {
    const plan = planDelivery([main, festac], lagos(19, 12));
    expect(plan.now?.branchId).toBe("festac");
    expect(plan.later).toBeNull();
    // Asking for "later" when it's open anyway cooks it now
    expect(pickStop(plan, "later")).toMatchObject({ stop: { branchId: "festac" }, at: null });
  });

  it("skips a kitchen that can't cook everything in the cart", () => {
    const plan = planDelivery([main, { ...festac, canCookNow: false, canCookLater: false }], lagos(19, 12));
    expect(plan.now?.branchId).toBe("main");
    expect(plan.later).toBeNull();
  });

  it("doesn't offer 'later' when the other kitchen is barely nearer", () => {
    const plan = planDelivery([main, { ...festac, km: 17 }], lagos(16, 12));
    expect(plan.now?.branchId).toBe("main");
    expect(plan.later).toBeNull();
  });

  it("late at night, with everything closed, offers the kitchen that opens soonest", () => {
    const plan = planDelivery([main, festac], lagos(16, 23));
    expect(plan.now).toBeNull();
    expect(plan.later).toMatchObject({ branchId: "main", at: lagos(17, 9) });
    expect(pickStop(plan, "now")).toBeNull(); // the order is refused unless the customer agreed to later
  });

  it("ignores branches that aren't on the map", () => {
    const plan = planDelivery([{ ...festac, km: null }, main], lagos(19, 12));
    expect(plan.now?.branchId).toBe("main");
  });
});

describe("scheduled orders", () => {
  it("start the kitchen clock at the scheduled time, not at payment", () => {
    const paid = lagos(16, 12);
    expect(cookFrom(paid, lagos(19, 10)).toISOString()).toBe(lagos(19, 10).toISOString());
    expect(cookFrom(paid, null)).toBe(paid);
    expect(cookFrom(paid, lagos(16, 11))).toBe(paid);
  });

  it("tell the customer on WhatsApp when we'll start cooking", () => {
    const text = orderUpdateMessage({ name: "Ada Obi", orderNumber: "DF-1-ABC123", status: "CONFIRMED", fulfillmentType: "DELIVERY", scheduledText: "Saturday at 10am", branchName: "Festac" })!;
    expect(text).toContain("we'll start cooking it Saturday at 10am at our Festac kitchen");
    expect(text).not.toContain("ready in about");
  });
});

describe("branch form rules", () => {
  const ok = { name: "Festac", address: "21 Road, Festac Town, Lagos", phone: "", latitude: 6.46, longitude: 3.28, openDays: [6, 0], opensAt: "10:00", closesAt: "20:00", isActive: true };
  const problem = (over: object) => {
    const r = BranchInputSchema.safeParse({ ...ok, ...over });
    return r.success ? null : r.error.issues[0].message;
  };
  it("accepts a normal branch and checks the times and days", () => {
    expect(problem({})).toBeNull();
    expect(problem({ opensAt: "", closesAt: "" })).toBeNull();
    expect(problem({ closesAt: "" })).toMatch(/both/);
    expect(problem({ opensAt: "20:00", closesAt: "10:00" })).toMatch(/after the opening/);
    expect(problem({ opensAt: "25:00" })).toMatch(/10:00/);
    expect(problem({ openDays: [] })).toMatch(/at least one day/);
    expect(problem({ openDays: [], isActive: false })).toBeNull();
    expect(problem({ latitude: null })).toMatch(/map/);
  });
});
