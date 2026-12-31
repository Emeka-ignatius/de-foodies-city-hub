import { describe, it, expect, vi } from "vitest";

vi.mock("../../lib/db", () => ({ db: {} }));

import { orderCancelledEmail, orderConfirmedEmail, orderDeliveredEmail, orderStatusEmail, welcomeEmail, type EmailOrder } from "../../lib/email/templates";
import { emailForStatus, isRealCustomerEmail } from "../../lib/order-emails";

const site = { url: "https://www.defoodiescityhub.com", logoUrl: "https://www.defoodiescityhub.com/assets/logo.png", whatsappUrl: "https://wa.me/2347044640086" };
const order: EmailOrder = {
  orderNumber: "DF-1042",
  customerName: "Ada Obi",
  fulfillmentType: "DELIVERY",
  items: [
    { name: "Rice & Chicken Combo", quantity: 2, lineTotal: 6400, details: ["Jollof Rice", "Chicken Thigh"] },
    { name: "Egusi <Soup>", quantity: 1, lineTotal: 4500, details: [] },
  ],
  subtotal: 10900,
  tax: 817.5,
  packFee: 0,
  deliveryFee: 3500,
  total: 15217.5,
  address: "22 Road, Festac Town",
  branchName: "De-Foodies Main Kitchen (Idimu)",
  branchAddress: "49 Olugbede St, Idimu",
  trackUrl: "https://www.defoodiescityhub.com/orders?o=DF-1042",
  whatsappUrl: site.whatsappUrl,
  imageUrl: null,
  isPreorder: false,
};

describe("customer emails", () => {
  it("welcomes a new customer by first name, with a link to the menu", () => {
    const m = welcomeEmail(site, { name: "Ada Obi" });
    expect(m.subject).toBe("Welcome to De-Foodies City Hub, Ada");
    expect(m.html).toContain(`href="${site.url}"`);
    expect(m.text).toContain(site.url);
  });

  it("confirms an order with the full receipt, and says 'first order' only on the first", () => {
    const first = orderConfirmedEmail(site, order, { firstOrder: true });
    expect(first.subject).toContain("first De-Foodies order");
    expect(first.html).toContain("First order welcome");
    expect(first.html).toContain("₦15,217.5");
    expect(first.html).toContain("Jollof Rice · Chicken Thigh");
    expect(first.text).toContain("Delivery: ₦3,500");
    const again = orderConfirmedEmail(site, order, { firstOrder: false });
    expect(again.subject).toBe("Order #DF-1042 confirmed: we're on it");
    expect(again.html).not.toContain("First order welcome");
  });

  it("escapes anything that came from a customer or the menu", () => {
    const m = orderConfirmedEmail(site, { ...order, customerName: '<img src=x onerror="alert(1)">' }, { firstOrder: false });
    expect(m.html).toContain("Egusi &lt;Soup&gt;");
    expect(m.html).not.toContain("<img src=x");
  });

  it("points guests (no account, so no tracking page) to WhatsApp instead", () => {
    const m = orderConfirmedEmail(site, { ...order, trackUrl: null }, { firstOrder: false });
    expect(m.html).toContain("Ask about your order on WhatsApp");
    expect(m.html).not.toContain("/orders?o=");
  });

  it("shows the rider and a call button when the order is on the way", () => {
    const m = orderStatusEmail(site, order, "OUT_FOR_DELIVERY", { etaMinutes: 23, rider: { name: "Tunde Bakare", phone: "+234 803 000 0000", company: "Chowdeck rider" } });
    expect(m.subject).toBe("Order #DF-1042 is on the way");
    expect(m.html).toContain("Arriving in about 25 mins");
    expect(m.html).toContain("Tunde Bakare");
    expect(m.html).toContain('href="tel:+2348030000000"');
  });

  it("tells pickup customers where to collect", () => {
    const m = orderStatusEmail(site, { ...order, fulfillmentType: "PICKUP" }, "READY");
    expect(m.subject).toBe("Order #DF-1042 is ready to collect");
    expect(m.html).toContain("49 Olugbede St, Idimu");
  });

  it("sends every star to the same review link (no review gating)", () => {
    const review = "https://g.page/r/abc/review";
    const m = orderDeliveredEmail(site, order, { deliveredAt: new Date("2026-12-10T18:42:00Z"), reviewUrl: review });
    expect(m.subject).toBe("Thank you, Ada! Order #DF-1042 delivered");
    expect(m.html.match(new RegExp(`href="${review}"`, "g"))).toHaveLength(5);
  });
});

describe("cancelled order email", () => {
  it("shows the full refund going back to how they paid, never a made-up card", () => {
    const m = orderCancelledEmail(site, order, { refund: "started" });
    expect(m.subject).toBe("Order #DF-1042 cancelled: your refund is on the way");
    expect(m.html).toContain("Refund started");
    expect(m.html).toContain("₦15,217.5");
    expect(m.html).toContain("The card or bank account you paid with");
    expect(m.html).not.toMatch(/ending in/i);
  });

  it("says the refund is being handled when Paystack's automatic refund didn't go through", () => {
    const m = orderCancelledEmail(site, order, { refund: "pending" });
    expect(m.html).toContain("Refund in progress");
    expect(m.text).toContain("our team is processing your ₦15,217.5 refund");
  });
});

describe("who gets which email", () => {
  it("skips addresses we made up ourselves", () => {
    expect(isRealCustomerEmail("ada@gmail.com")).toBe(true);
    expect(isRealCustomerEmail("2348031234567@preorder.defoodiescityhub.com")).toBe(false);
    expect(isRealCustomerEmail("customer@defoodiescityhub.com")).toBe(false);
    expect(isRealCustomerEmail(null)).toBe(false);
  });

  it("emails each step forward, but not dine-in (they're at the table)", () => {
    expect(emailForStatus("PREPARING", "DELIVERY")).toBe("PREPARING");
    expect(emailForStatus("OUT_FOR_DELIVERY", "DELIVERY")).toBe("OUT_FOR_DELIVERY");
    expect(emailForStatus("DELIVERED", "PICKUP")).toBe("DELIVERED");
    expect(emailForStatus("CONFIRMED", "DELIVERY")).toBeNull();
    expect(emailForStatus("CANCELLED", "DELIVERY")).toBeNull();
    expect(emailForStatus("PREPARING", "DINE_IN")).toBeNull();
  });
});

describe("welcomeEmail first-order offer", () => {
  const offer = { code: "FIRST1K", description: "₦1,000 off, on food worth ₦5,000 or more", endsLabel: "31 Jan" };

  it("shows the code and an auto-apply link when an offer is live", () => {
    const m = welcomeEmail(site, { name: "Ada Obi" }, offer);
    expect(m.html).toContain("FIRST1K");
    expect(m.html).toContain("https://www.defoodiescityhub.com/?code=FIRST1K");
    expect(m.text).toContain("Use code FIRST1K (ends 31 Jan)");
  });

  it("is unchanged when there is no offer", () => {
    const m = welcomeEmail(site, { name: "Ada Obi" });
    expect(m.html).not.toContain("first order offer");
    expect(m.text).not.toContain("Use code");
  });
});
