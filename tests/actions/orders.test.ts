import { describe, it, expect, vi, beforeEach } from "vitest";
import { createInstantOrderAction } from "../../actions/orders";
import { CreateOrderSchema } from "../../lib/schemas/orders";
import { FulfillmentType } from "@prisma/client";


// Mock db
vi.mock("../../lib/db", () => {
  return {
    db: {
      $transaction: vi.fn(async (callback) => {
        return await callback(mockTx);
      }),
    },
  };
});

const mockTx = {
  branch: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
  },

  menuItem: {
    findMany: vi.fn(),
  },
  branchMenuItem: {
    findMany: vi.fn(),
  },
  instantOrder: {
    create: vi.fn(),
  },
  instantOrderItem: {
    create: vi.fn(),
  },
};

describe("createInstantOrderAction & CreateOrderSchema", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates valid order input using CreateOrderSchema", () => {
    const input = {
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.DELIVERY,
      deliveryAddress: "123 Food Street",
      items: [
        {
          menuItemId: "item-1",
          quantity: 2,
          selectedModifiers: [{ name: "Extra Cheese", priceDelta: "500.00" }],
        },
      ],
    };
    const parsed = CreateOrderSchema.parse(input);
    expect(parsed.branchId).toBe("branch-1");
  });

  it("throws error when branch is inactive", async () => {
    mockTx.branch.findUnique.mockResolvedValueOnce({
      id: "branch-1",
      isActive: false,
    });

    await expect(
      createInstantOrderAction({
        branchId: "branch-1",
        fulfillmentType: FulfillmentType.PICKUP,
        items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
      })
    ).rejects.toThrow("Branch is inactive or does not exist");
  });

  it("throws error when item is unavailable", async () => {
    mockTx.branch.findUnique.mockResolvedValueOnce({
      id: "branch-1",
      isActive: true,
    });
    mockTx.menuItem.findMany.mockResolvedValueOnce([
      {
        id: "item-1",
        title: "Burger",
        basePrice: "2500.00",
        isAvailable: false,
      },
    ]);
    mockTx.branchMenuItem.findMany.mockResolvedValueOnce([]);

    await expect(
      createInstantOrderAction({
        branchId: "branch-1",
        fulfillmentType: FulfillmentType.PICKUP,
        items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
      })
    ).rejects.toThrow("Menu item item-1 is unavailable");
  });

  it("uses authoritative pricing and creates immutable item snapshot", async () => {
    mockTx.branch.findUnique.mockResolvedValueOnce({
      id: "branch-1",
      isActive: true,
    });
    mockTx.menuItem.findMany.mockResolvedValueOnce([
      {
        id: "item-1",
        title: "Jollof Rice Combo",
        basePrice: "4000.00",
        isAvailable: true,
      },
    ]);
    // Branch override sets price to 4500.00
    mockTx.branchMenuItem.findMany.mockResolvedValueOnce([
      {
        branchId: "branch-1",
        menuItemId: "item-1",
        isAvailableAtBranch: true,
        branchPriceOverride: "4500.00",
      },
    ]);

    mockTx.instantOrder.create.mockResolvedValueOnce({
      id: "order-123",
      orderNumber: "DF-123456",
      totalAmount: "10000.00",
      status: "AWAITING_PAYMENT",
      paymentStatus: "PENDING",
    });

    mockTx.instantOrderItem.create.mockResolvedValueOnce({
      id: "item-snap-1",
    });

    const result = await createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: [
        {
          menuItemId: "item-1",
          quantity: 2,
          selectedModifiers: [{ name: "Extra Plantain", priceDelta: "500.00" }],
        },
      ],
    });

    // Authoritative total = (4500.00 + 500.00) * 2 = 10000.00
    expect(mockTx.instantOrder.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          totalAmount: "10000.00",
          status: "AWAITING_PAYMENT",
          paymentStatus: "PENDING",
        }),
      })
    );

    // Verify immutable snapshot created
    expect(mockTx.instantOrderItem.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          itemNameSnapshot: "Jollof Rice Combo",
          quantity: 2,
        }),
      })
    );

    expect(result.status).toBe("AWAITING_PAYMENT");
  });
});
