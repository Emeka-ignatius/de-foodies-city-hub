import { describe, it, expect } from "vitest";
import { homeForRole, resolvePostLoginPath } from "../../lib/roles";
import { getNavLinks } from "../../constants/nav";

describe("homeForRole", () => {
  it.each([
    ["SYSTEM_ADMIN", "/admin"],
    ["ADMIN", "/admin"],
    ["KITCHEN_STAFF", "/kitchen"],
    ["DELIVERY_AGENT", "/delivery"],
    ["CUSTOMER", "/"],
    [undefined, "/"],
  ])("%s -> %s", (role, path) => {
    expect(homeForRole(role)).toBe(path);
  });
});

describe("resolvePostLoginPath", () => {
  it("sends staff to their portal by default", () => {
    expect(resolvePostLoginPath("KITCHEN_STAFF")).toBe("/kitchen");
  });
  it("ignores a callback outside the staff member's portal", () => {
    expect(resolvePostLoginPath("DELIVERY_AGENT", "/checkout")).toBe("/delivery");
  });
  it("honors a callback inside the portal", () => {
    expect(resolvePostLoginPath("ADMIN", "/admin/menu")).toBe("/admin/menu");
  });
  it("honors a customer's callback, e.g. returning to checkout", () => {
    expect(resolvePostLoginPath("CUSTOMER", "/checkout")).toBe("/checkout");
  });
  it("rejects open-redirect callbacks", () => {
    expect(resolvePostLoginPath("CUSTOMER", "//evil.com")).toBe("/");
    expect(resolvePostLoginPath("CUSTOMER", "https://evil.com")).toBe("/");
  });
});

describe("nav tabs", () => {
  it("shows Tracking only to signed-in customers", () => {
    const labels = (role?: string, authed = true) => getNavLinks(role, authed).map((l) => l.label);
    expect(labels("CUSTOMER")).toContain("Tracking");
    expect(labels(undefined, false)).not.toContain("Tracking");
    expect(labels("KITCHEN_STAFF")).not.toContain("Tracking");
    expect(labels("ADMIN")).not.toContain("Tracking");
  });
});
