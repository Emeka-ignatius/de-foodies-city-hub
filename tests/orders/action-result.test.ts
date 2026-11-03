import { describe, it, expect } from "vitest";
import { guard, unwrap, UserFacingError } from "../../lib/action-result";

describe("guard", () => {
  it("returns data on success", async () => {
    expect(await guard(async () => 42)).toEqual({ ok: true, data: 42 });
  });

  it("turns a UserFacingError into a readable result (so the message survives production)", async () => {
    const res = await guard(async () => {
      throw new UserFacingError("Choose exactly 8 meals (you chose 5)");
    });
    expect(res).toEqual({ ok: false, error: "Choose exactly 8 meals (you chose 5)" });
  });

  it("does NOT convert unexpected errors: a database error must never be shown to a customer", async () => {
    await expect(
      guard(async () => {
        throw new Error('Invalid `prisma.subscription.deleteMany()` invocation: Expected SubscriptionStatus');
      })
    ).rejects.toThrow("Invalid `prisma.subscription.deleteMany()`");
  });
});

describe("unwrap", () => {
  it("returns the data of a successful result", () => {
    expect(unwrap({ ok: true, data: "x" })).toBe("x");
  });
  it("throws an Error carrying the readable message for a failed one", () => {
    expect(() => unwrap({ ok: false, error: "Your next delivery is already being prepared." })).toThrow(
      "Your next delivery is already being prepared."
    );
  });
});
