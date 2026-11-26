import { describe, it, expect } from "vitest";
import { isComingSoonOn, shouldShowComingSoon } from "../../lib/coming-soon";

describe("coming-soon mode", () => {
  it("is only on when COMING_SOON is exactly true (any case, spaces ignored)", () => {
    expect(isComingSoonOn("true")).toBe(true);
    expect(isComingSoonOn(" TRUE ")).toBe(true);
    for (const v of [undefined, "", "false", "1", "yes", "off"]) expect(isComingSoonOn(v)).toBe(false);
  });

  it("covers the public site, including sign-up and checkout", () => {
    for (const p of ["/", "/menu", "/sign-up", "/checkout", "/orders", "/orders/DF-1", "/subscriptions", "/events", "/adminx", "/loginx"]) {
      expect(shouldShowComingSoon(p), p).toBe(true);
    }
  });

  it("keeps sign-in, staff portals, the coming-soon page and the APIs working", () => {
    for (const p of ["/coming-soon", "/login", "/forgot-password", "/reset-password", "/admin", "/admin/catalog", "/kitchen", "/delivery", "/api/webhooks/payment", "/api/auth/session", "/api/cron/subscriptions"]) {
      expect(shouldShowComingSoon(p), p).toBe(false);
    }
  });
});
