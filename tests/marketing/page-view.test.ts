import { it, expect } from "vitest";
import { cleanPageView } from "../../lib/page-view";

const clean = (path: string) => cleanPageView({ type: "pageview", url: `https://x.test${path}` })?.url ?? null;

it("page views never carry tokens, codes or staff pages", () => {
  expect(clean("/orders?o=DF-1&t=secret")).toBe("https://x.test/orders");
  expect(clean("/reset-password?token=secret")).toBe("https://x.test/reset-password");
  expect(clean("/?code=THANKSABC&utm_source=instagram#x")).toBe("https://x.test/?utm_source=instagram");
  expect(clean("/admin/orders?q=ada")).toBeNull();
  expect(cleanPageView({ url: "not a url" })).toBeNull();
});
