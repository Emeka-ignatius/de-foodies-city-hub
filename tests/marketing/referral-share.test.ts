import { describe, expect, it } from "vitest";
import { orderUpdateMessage } from "../../lib/whatsapp";

const referral = { code: "ADA7K2P", link: "https://www.defoodiescityhub.com/?utm_source=referral&code=ADA7K2P", friendAmount: 500, rewardAmount: 500 };
const base = { name: "Ada Obi", orderNumber: "DF-1-ABC123", referral };

describe("referral code in the last WhatsApp message", () => {
  it("is added when the food is on its way", () => {
    const text = orderUpdateMessage({ ...base, status: "OUT_FOR_DELIVERY", fulfillmentType: "DELIVERY" })!;
    expect(text).toContain("*ADA7K2P*");
    expect(text).toContain("they get ₦500 off their first order");
    expect(text).toContain(referral.link);
    expect(text.indexOf("keep your phone close")).toBeLessThan(text.indexOf("P.S.")); // the delivery info comes first
  });

  it("is added when a pickup is ready to collect, but not to a delivery that's still waiting for its rider", () => {
    expect(orderUpdateMessage({ ...base, status: "READY", fulfillmentType: "PICKUP" })).toContain("ADA7K2P");
    expect(orderUpdateMessage({ ...base, status: "READY", fulfillmentType: "DELIVERY" })).not.toContain("ADA7K2P");
  });

  it("is never in the first messages, and missing when the offer is off", () => {
    expect(orderUpdateMessage({ ...base, status: "CONFIRMED", fulfillmentType: "DELIVERY" })).not.toContain("ADA7K2P");
    expect(orderUpdateMessage({ ...base, status: "PREPARING", fulfillmentType: "DELIVERY" })).not.toContain("ADA7K2P");
    expect(orderUpdateMessage({ ...base, referral: null, status: "OUT_FOR_DELIVERY", fulfillmentType: "DELIVERY" })).not.toContain("P.S.");
  });
});
