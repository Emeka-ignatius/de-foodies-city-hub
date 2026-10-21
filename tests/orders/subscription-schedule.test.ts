import { describe, it, expect } from "vitest";
import { addDays, changeDeadline, isChangeLocked, nextOpenDelivery, stepDays } from "../../lib/subscription-schedule";

describe("subscription schedule", () => {
  const delivery = new Date(2026, 10, 1); // Sun 1 Nov 2026, midnight

  it("steps in whole weeks", () => {
    expect(stepDays(1)).toBe(7);
    expect(stepDays(2)).toBe(14);
    expect(stepDays(4)).toBe(28);
    expect(addDays(delivery, 14).getDate()).toBe(15);
  });

  it("locks changes inside the cutoff window", () => {
    const cutoff = changeDeadline(delivery, 48); // Fri 30 Oct 00:00
    expect(cutoff.getDate()).toBe(30);
    expect(isChangeLocked(delivery, new Date(2026, 9, 29, 12), 48)).toBe(false);
    expect(isChangeLocked(delivery, new Date(2026, 9, 30, 0, 0), 48)).toBe(true);
    expect(isChangeLocked(delivery, new Date(2026, 9, 31), 48)).toBe(true);
  });

  it("jumps to the first delivery still open for changes", () => {
    const now = new Date(2026, 9, 31); // already inside the 1 Nov cutoff
    const next = nextOpenDelivery(delivery, 1, now, 48);
    expect(next.getDate()).toBe(8); // Sun 8 Nov
  });

  it("respects a bi-weekly rhythm when jumping", () => {
    const now = new Date(2026, 9, 31);
    expect(nextOpenDelivery(delivery, 2, now, 48).getDate()).toBe(15);
  });
});
