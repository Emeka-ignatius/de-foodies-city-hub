import { describe, it, expect } from "vitest";
import { Prisma, Role, FulfillmentStatus, PaymentStatus } from "@prisma/client";
import { db } from "../../lib/db";

describe("Database Schema & Client Configuration", () => {
  it("should export db singleton from lib/db.ts", () => {
    expect(db).toBeDefined();
  });

  it("should verify Prisma client model definitions exist in generated types", () => {
    // Ensure key models from schema are represented in Prisma namespace
    expect(Prisma.ModelName.User).toBe("User");
    expect(Prisma.ModelName.Branch).toBe("Branch");
    expect(Prisma.ModelName.Category).toBe("Category");
    expect(Prisma.ModelName.MenuItem).toBe("MenuItem");
    expect(Prisma.ModelName.BranchMenuItem).toBe("BranchMenuItem");
    expect(Prisma.ModelName.InstantOrder).toBe("InstantOrder");
    expect(Prisma.ModelName.InstantOrderItem).toBe("InstantOrderItem");
    expect(Prisma.ModelName.OrderStatusHistory).toBe("OrderStatusHistory");
  });

  it("should verify Role enum values match RBAC specifications", () => {
    expect(Role.SYSTEM_ADMIN).toBe("SYSTEM_ADMIN");
    expect(Role.ADMIN).toBe("ADMIN");
    expect(Role.KITCHEN_STAFF).toBe("KITCHEN_STAFF");
    expect(Role.DELIVERY_AGENT).toBe("DELIVERY_AGENT");
    expect(Role.CUSTOMER).toBe("CUSTOMER");
  });

  it("should verify FulfillmentStatus and PaymentStatus enum values", () => {
    expect(FulfillmentStatus.CONFIRMED).toBe("CONFIRMED");
    expect(FulfillmentStatus.PREPARING).toBe("PREPARING");
    expect(FulfillmentStatus.READY).toBe("READY");
    expect(FulfillmentStatus.OUT_FOR_DELIVERY).toBe("OUT_FOR_DELIVERY");
    expect(FulfillmentStatus.DELIVERED).toBe("DELIVERED");

    expect(PaymentStatus.PENDING).toBe("PENDING");
    expect(PaymentStatus.PAID).toBe("PAID");
  });
});
