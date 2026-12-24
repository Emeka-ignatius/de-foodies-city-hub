import { describe, expect, it, vi } from "vitest";

vi.mock("../../lib/db", () => ({ db: {} }));

import { parseLagosLocal, pauseFields } from "../../lib/branch-pause-service";

const NOW = new Date(Date.UTC(2026, 11, 24, 11, 0)); // Thursday 24 Dec 2026, 12:00 Lagos

const fails = (input: unknown) => {
  try {
    pauseFields(input, NOW);
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

describe("pausing a branch: what the admin can ask for", () => {
  it("reads the date box as Lagos time", () => {
    expect(parseLagosLocal("2026-12-25T10:00")?.toISOString()).toBe("2026-12-25T09:00:00.000Z");
    expect(parseLagosLocal("tomorrow")).toBeNull();
    expect(parseLagosLocal("2026-13-45T10:00")).toBeNull();
  });

  it("keeps taking orders for later when it has a time to be back", () => {
    expect(pauseFields({ branchId: "b1", mode: "LATER", until: "2026-12-25T10:00", note: "  We're resting today. " }, NOW)).toEqual({
      branchId: "b1",
      pauseMode: "LATER",
      pausedUntil: new Date("2026-12-25T09:00:00.000Z"),
      pauseNote: "We're resting today.",
    });
  });

  it("can't take orders for later without saying when", () => {
    expect(fails({ branchId: "b1", mode: "LATER", until: "" })).toMatch(/when you'll be back/);
  });

  it("a full stop may have no end time, and no note", () => {
    expect(pauseFields({ branchId: "b1", mode: "STOP" }, NOW)).toMatchObject({ pauseMode: "STOP", pausedUntil: null, pauseNote: null });
  });

  it("refuses a time in the past, one too far ahead, a long note and extra fields", () => {
    expect(fails({ branchId: "b1", mode: "STOP", until: "2026-12-24T11:00" })).toMatch(/in the future/);
    expect(fails({ branchId: "b1", mode: "STOP", until: "2027-03-01T10:00" })).toMatch(/up to 30 days/);
    expect(fails({ branchId: "b1", mode: "STOP", note: "x".repeat(141) })).toMatch(/140 characters/);
    expect(fails({ branchId: "b1", mode: "STOP", isActive: false })).not.toBeNull();
    expect(fails({ branchId: "b1", mode: "MAYBE" })).not.toBeNull();
  });
});
