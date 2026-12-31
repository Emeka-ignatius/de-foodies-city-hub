import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

async function load(pixelId: string) {
  vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", pixelId);
  return import("../../lib/meta-pixel");
}

describe("Meta Pixel helper", () => {
  it("turns cart lines into Meta's commerce fields, in naira", async () => {
    const { cartParams } = await load("123");
    const params = cartParams([
      { menuItemId: "jollof", quantity: 2, lineUnitPrice: 3500 },
      { menuItemId: "chapman", quantity: 1, lineUnitPrice: 1500 },
    ]);
    expect(params).toMatchObject({
      content_type: "product",
      content_ids: ["jollof", "chapman"],
      num_items: 3,
      value: 8500,
      currency: "NGN",
    });
    expect(cartParams([{ menuItemId: "jollof", quantity: 1, lineUnitPrice: 3500 }], 4200).value).toBe(4200);
  });

  it("sends Purchase with the order number as the event ID", async () => {
    const fbq = vi.fn();
    vi.stubGlobal("window", { fbq, location: { pathname: "/checkout" } });
    const { metaTrack } = await load("123");
    metaTrack("Purchase", { value: 5000, currency: "NGN" }, "DF-1");
    expect(fbq).toHaveBeenCalledWith("track", "Purchase", { value: 5000, currency: "NGN" }, { eventID: "DF-1" });
  });

  it("does nothing when no pixel ID is set", async () => {
    const fbq = vi.fn();
    vi.stubGlobal("window", { fbq, location: { pathname: "/checkout" } });
    const { metaTrack, META_PIXEL_ID } = await load("");
    metaTrack("AddToCart", { value: 1 });
    expect(META_PIXEL_ID).toBe("");
    expect(fbq).not.toHaveBeenCalled();
  });

  it("keeps only the digits of the ID, so it can't break the page script", async () => {
    const { META_PIXEL_ID } = await load(" 1234'); alert(1)//5 ");
    expect(META_PIXEL_ID).toBe("123415");
  });
});

describe("pages the pixel must stay off", () => {
  it("blocks pages whose address carries a private token", async () => {
    const { isPixelBlocked } = await load("123");
    expect(isPixelBlocked("/orders")).toBe(true);
    expect(isPixelBlocked("/orders/abc")).toBe(true);
    expect(isPixelBlocked("/reset-password")).toBe(true);
    expect(isPixelBlocked("/set-password")).toBe(true);
    expect(isPixelBlocked("/menu")).toBe(false);
    expect(isPixelBlocked("/ordersomething")).toBe(false);
  });
  it("metaTrack does nothing on a blocked page", async () => {
    const fbq = vi.fn();
    vi.stubGlobal("window", { fbq, location: { pathname: "/orders" } });
    const { metaTrack } = await load("123");
    metaTrack("PageView");
    expect(fbq).not.toHaveBeenCalled();
    vi.stubGlobal("window", { fbq, location: { pathname: "/menu" } });
    metaTrack("PageView");
    expect(fbq).toHaveBeenCalledWith("track", "PageView");
  });
});
