import { describe, it, expect } from "vitest";
import { canRoleTransitionStatus } from "../../lib/auth-guard";

describe("RBAC Transition Guard", () => {
  it("allows KITCHEN_STAFF to transition CONFIRMED -> PREPARING -> READY", () => {
    expect(
      canRoleTransitionStatus("KITCHEN_STAFF", "CONFIRMED", "PREPARING")
    ).toBe(true);
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "PREPARING", "READY")).toBe(
      true
    );
  });

  it("rejects KITCHEN_STAFF attempting READY -> DELIVERED", () => {
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "READY", "DELIVERED")).toBe(
      false
    );
  });

  it("blocks AWAITING_PAYMENT -> CONFIRMED for all roles (webhook-only transition)", () => {
    expect(
      canRoleTransitionStatus("ADMIN", "AWAITING_PAYMENT", "CONFIRMED")
    ).toBe(false);
    expect(
      canRoleTransitionStatus("SYSTEM_ADMIN", "AWAITING_PAYMENT", "CONFIRMED")
    ).toBe(false);
    expect(
      canRoleTransitionStatus("KITCHEN_STAFF", "AWAITING_PAYMENT", "CONFIRMED")
    ).toBe(false);
  });

  it("allows DELIVERY_AGENT to transition READY -> OUT_FOR_DELIVERY -> DELIVERED", () => {
    expect(
      canRoleTransitionStatus("DELIVERY_AGENT", "READY", "OUT_FOR_DELIVERY")
    ).toBe(true);
    expect(
      canRoleTransitionStatus("DELIVERY_AGENT", "OUT_FOR_DELIVERY", "DELIVERED")
    ).toBe(true);
  });

  it("allows ADMIN and SYSTEM_ADMIN any transition except AWAITING_PAYMENT -> CONFIRMED", () => {
    expect(canRoleTransitionStatus("ADMIN", "PREPARING", "CANCELLED")).toBe(
      true
    );
    expect(canRoleTransitionStatus("SYSTEM_ADMIN", "READY", "DELIVERED")).toBe(
      true
    );
  });

  it("rejects CUSTOMER from making any fulfillment status transitions", () => {
    expect(canRoleTransitionStatus("CUSTOMER", "CONFIRMED", "PREPARING")).toBe(
      false
    );
    expect(canRoleTransitionStatus("CUSTOMER", "PREPARING", "CANCELLED")).toBe(
      false
    );
  });
  it("lets KITCHEN_STAFF finish a PICKUP or DINE_IN order (collected / served) since no one else would", () => {
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "READY", "DELIVERED", "PICKUP" as never)).toBe(true);
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "READY", "DELIVERED", "DINE_IN" as never)).toBe(true);
  });

  it("still keeps DELIVERY orders for delivery agents: kitchen can't mark them delivered", () => {
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "READY", "DELIVERED", "DELIVERY" as never)).toBe(false);
    // unknown type is treated as delivery (the safe default)
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "READY", "DELIVERED")).toBe(false);
  });

  it("kitchen still can't skip steps for pickup / dine-in", () => {
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "PREPARING", "DELIVERED", "DINE_IN" as never)).toBe(false);
    expect(canRoleTransitionStatus("KITCHEN_STAFF", "CONFIRMED", "DELIVERED", "PICKUP" as never)).toBe(false);
  });
});
