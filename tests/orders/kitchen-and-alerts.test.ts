import { describe, it, expect, afterEach } from "vitest";
import { kitchenClock, mmss } from "../../lib/kitchen-timer";
import { orderUpdateMessage } from "../../lib/whatsapp";
import { newOrderAlertEmail, type EmailOrder } from "../../lib/email/templates";
import { orderAlertRecipients } from "../../lib/order-emails";

const paidAt = "2026-12-20T15:00:00.000Z";
const at = (min: number) => new Date(paidAt).getTime() + min * 60_000;

describe("kitchen clock: against the 60 minutes promised from payment", () => {
  it("new, then flagged if nobody starts, then cooking, hurry, late", () => {
    expect(kitchenClock({ status: "CONFIRMED", paidAt }, at(2)).clock).toBe("waiting");
    expect(kitchenClock({ status: "CONFIRMED", paidAt }, at(6)).clock).toBe("start-now");
    const cooking = kitchenClock({ status: "PREPARING", paidAt, preparingAt: at(8) as unknown as string }, at(20));
    expect(cooking.clock).toBe("cooking");
    expect(kitchenClock({ status: "PREPARING", paidAt }, at(51)).clock).toBe("soon");
    expect(kitchenClock({ status: "CONFIRMED", paidAt }, at(61)).clock).toBe("late");
    expect(kitchenClock({ status: "READY", paidAt }, at(90)).clock).toBe("done");
  });

  it("starting late doesn't move the deadline", () => {
    const t = kitchenClock({ status: "PREPARING", paidAt, preparingAt: new Date(at(30)).toISOString() }, at(40));
    expect(mmss(t.leftMs)).toBe("20:00");
    expect(mmss(t.cookingMs!)).toBe("10:00");
    expect(mmss(-190_000)).toBe("-3:10");
  });
});

describe("WhatsApp messages to the customer", () => {
  const base = { name: "Oyebade Fausat", orderNumber: "DF-1797780455449-9A17950A80", fulfillmentType: "DELIVERY", trackUrl: "https://x.test/orders?o=1&t=abc" };

  it("confirmation names the order, the payment, the dishes and the time", () => {
    const m = orderUpdateMessage({ ...base, status: "CONFIRMED", total: 7900, items: [{ quantity: 1, name: "Spaghetti Combo" }], readyText: "45–60 mins" })!;
    expect(m).toContain("Hi Oyebade!");
    expect(m).toContain("#950A80");
    expect(m).toContain("₦7,900");
    expect(m).toContain("1× Spaghetti Combo");
    expect(m).toContain("45–60 mins");
    expect(m).toContain(base.trackUrl);
  });

  it("each step has its own message; pickup says where to collect; nothing for finished orders", () => {
    expect(orderUpdateMessage({ ...base, status: "OUT_FOR_DELIVERY", rider: { name: "Musa", phone: "0803" } })).toContain("Your rider is Musa (0803)");
    expect(orderUpdateMessage({ ...base, fulfillmentType: "PICKUP", status: "READY", branchName: "Idimu" })).toContain("ready to collect at Idimu");
    expect(orderUpdateMessage({ ...base, status: "CANCELLED" })).toBeNull();
    expect(orderUpdateMessage({ ...base, status: "DELIVERED" })).toBeNull();
  });
});

describe("new order alert for the team", () => {
  const before = process.env.ORDER_ALERT_EMAIL;
  afterEach(() => {
    process.env.ORDER_ALERT_EMAIL = before;
  });

  it("goes to every address in ORDER_ALERT_EMAIL, and to nobody when it's empty", () => {
    process.env.ORDER_ALERT_EMAIL = " owner@x.com, chef@x.com ,not-an-email";
    expect(orderAlertRecipients()).toEqual(["owner@x.com", "chef@x.com"]);
    process.env.ORDER_ALERT_EMAIL = "";
    expect(orderAlertRecipients()).toEqual([]);
  });

  it("has what's needed to start cooking and message the customer", () => {
    const o: EmailOrder = {
      orderNumber: "DF-1-ABC123", customerName: "Ada <b>Obi</b>", fulfillmentType: "DELIVERY",
      items: [{ name: "Spaghetti Combo", quantity: 1, lineTotal: 5500, details: ["With Turkey"] }],
      subtotal: 5500, discount: 0, tax: 412.5, packFee: 400, deliveryFee: 1900, total: 8212.5,
      address: "12 Olugbede St", branchName: "Idimu", branchAddress: null, trackUrl: null, whatsappUrl: null, imageUrl: null, isPreorder: false,
    };
    const m = newOrderAlertEmail({ url: "https://x.test", logoUrl: "", whatsappUrl: null }, o, {
      phone: "2348031234567", email: "ada@x.com", courier: "Chowdeck", source: "TikTok", adminUrl: "https://x.test/admin/orders?q=DF-1-ABC123", whatsappUrl: "https://wa.me/2348031234567?text=hi",
    });
    expect(m.subject).toContain("₦8,212.5");
    for (const s of ["Spaghetti Combo", "With Turkey", "12 Olugbede St", "Chowdeck", "TikTok", "2348031234567", "https://wa.me/2348031234567?text=hi", "Message Ada on WhatsApp"]) expect(m.html).toContain(s);
    expect(m.html).not.toContain("<b>Obi</b>");
  });
});
