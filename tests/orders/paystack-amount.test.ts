import { describe, it, expect } from "vitest";
import { paidTowardOrderKobo } from "../../lib/paystack-amount";
import { computePayable } from "../../lib/pricing";

describe("paidTowardOrderKobo", () => {
  it("ignores the fee Paystack adds on top for the customer (real failing transaction)", () => {
    // ₦34,400 of food + delivery + VAT = ₦38,480, but the customer was charged ₦39,167.52.
    const paid = paidTowardOrderKobo({ amount: 3916752, requested_amount: 3848000 });
    expect(paid).toBe(computePayable("34400", "DELIVERY").totalKobo);
  });

  it("uses the amount when the business pays the fee", () => {
    expect(paidTowardOrderKobo({ amount: 3848000, requested_amount: 3848000 })).toBe(3848000);
    expect(paidTowardOrderKobo({ amount: 3848000 })).toBe(3848000);
  });

  it("never counts more than was actually paid", () => {
    expect(paidTowardOrderKobo({ amount: 100, requested_amount: 3848000 })).toBe(100);
    expect(paidTowardOrderKobo(undefined)).toBe(0);
  });

  it("still catches a payment that was requested for less than the order", () => {
    // Someone who edits the popup amount: what they asked to pay no longer matches the order.
    expect(paidTowardOrderKobo({ amount: 10150, requested_amount: 10000 })).not.toBe(3848000);
  });
});
