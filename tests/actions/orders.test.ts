import { describe, it, expect, vi, beforeEach } from "vitest";
import { createInstantOrderAction as placeOrder } from "../../actions/orders";
import { resetRateLimits } from "../../lib/rate-limit";
import { CreateOrderSchema } from "../../lib/schemas/orders";
import { FulfillmentType } from "@prisma/client";


const { mockEnabledTypes } = vi.hoisted(() => ({ mockEnabledTypes: vi.fn() }));
vi.mock("../../lib/features", () => ({ getEnabledFulfillmentTypes: mockEnabledTypes }));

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
    findMany: vi.fn().mockResolvedValue([]),
  },

  menuItem: {
    findMany: vi.fn(),
  },
  branchMenuItem: {
    findMany: vi.fn(),
  },
  instantOrder: {
    create: vi.fn(),
    findFirst: vi.fn(),
  },
  diningTable: {
    findUnique: vi.fn(),
  },
  instantOrderItem: {
    create: vi.fn(),
  },
};

/** Nobody is signed in during these tests, so every order is a guest order and must say who it is for. */
const guest = { guestName: "Ada Obi", guestEmail: "ada@example.com", guestPhone: "08031234567" };
const createInstantOrderAction = (input: Parameters<typeof placeOrder>[0]) => placeOrder({ ...guest, ...input });

describe("createInstantOrderAction & CreateOrderSchema", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    mockEnabledTypes.mockResolvedValue(["DELIVERY", "PICKUP", "DINE_IN"]);
  });

  it("refuses pickup and dine-in while they are switched off (online-only launch), creating nothing", async () => {
    mockEnabledTypes.mockResolvedValue(["DELIVERY"]);
    for (const type of [FulfillmentType.PICKUP, FulfillmentType.DINE_IN]) {
      const res = await createInstantOrderAction({
        branchId: "branch-1",
        fulfillmentType: type,
        items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
      });
      expect(res).toMatchObject({ ok: false, code: "FULFILLMENT_UNAVAILABLE" });
    }
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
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

  it("returns BRANCH_CLOSED (not a thrown error) when the branch is inactive", async () => {
    mockTx.branch.findUnique.mockResolvedValueOnce({
      id: "branch-1",
      isActive: false,
    });

    const res = await createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
    });
    expect(res).toMatchObject({ ok: false, code: "BRANCH_CLOSED" });
    if (!res.ok) expect(res.message).toMatch(/not taking orders/);
  });

  it("returns ITEM_UNAVAILABLE naming the dish when an item is unavailable", async () => {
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

    const res = await createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
    });
    expect(res).toMatchObject({ ok: false, code: "ITEM_UNAVAILABLE", menuItemIds: ["item-1"] });
    if (!res.ok) expect(res.message).toContain("Burger");
  });

  describe("option prices come from the menu, never the browser", () => {
    const dish = (groups: unknown[]) => {
      mockTx.branch.findUnique.mockResolvedValue({ id: "branch-1", isActive: true });
      mockTx.menuItem.findMany.mockResolvedValue([{ id: "item-1", title: "Jollof", basePrice: "4000.00", isAvailable: true, modifierGroups: groups }]);
      mockTx.branchMenuItem.findMany.mockResolvedValue([]);
      mockTx.instantOrder.create.mockResolvedValue({ id: "o1", orderNumber: "DF-1", status: "AWAITING_PAYMENT", paymentStatus: "PENDING" });
      mockTx.instantOrderItem.create.mockResolvedValue({});
    };
    const extras = [{ id: "g1", name: "Extras", isRequired: false, minSelect: 0, maxSelect: 1, options: [{ name: "Plantain", priceDelta: "500.00", isAvailable: true }] }];
    const order = (selectedModifiers: { name: string; priceDelta: string }[]) =>
      createInstantOrderAction({
        branchId: "branch-1",
        fulfillmentType: FulfillmentType.DELIVERY,
        items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers }],
      });

    it("ignores a tampered price and charges the real one", async () => {
      dish(extras);
      const res = await order([{ name: "Plantain", priceDelta: "-3999.00" }]);
      expect(res.ok).toBe(true);
      expect(mockTx.instantOrder.create.mock.calls[0][0].data.totalAmount).toBe("4500.00");
      expect(mockTx.instantOrderItem.create.mock.calls[0][0].data.modifiersSnapshotJson).toBe(JSON.stringify([{ name: "Plantain", priceDelta: "500.00" }]));
    });

    it("rejects an option the dish doesn't have", async () => {
      dish(extras);
      expect(await order([{ name: "Free Lobster", priceDelta: "0" }])).toMatchObject({ ok: false, code: "INVALID_ORDER" });
      expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
    });

    it("rejects an option that's switched off", async () => {
      dish([{ ...extras[0], options: [{ name: "Plantain", priceDelta: "500.00", isAvailable: false }] }]);
      expect(await order([{ name: "Plantain", priceDelta: "500.00" }])).toMatchObject({ ok: false, code: "INVALID_ORDER" });
    });

    it("enforces required groups and the most a customer can pick", async () => {
      dish([{ ...extras[0], isRequired: true, minSelect: 1 }]);
      expect(await order([])).toMatchObject({ ok: false, code: "INVALID_ORDER" });
      dish([{ ...extras[0], options: [{ name: "A", priceDelta: "1", isAvailable: true }, { name: "B", priceDelta: "1", isAvailable: true }] }]);
      expect(await order([{ name: "A", priceDelta: "1" }, { name: "B", priceDelta: "1" }])).toMatchObject({ ok: false, code: "INVALID_ORDER" });
    });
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
        modifierGroups: [
          { id: "g1", name: "Extras", isRequired: false, minSelect: 0, maxSelect: 3, options: [{ name: "Extra Plantain", priceDelta: "500.00", isAvailable: true }] },
        ],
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

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.status).toBe("AWAITING_PAYMENT");
  });
  it("refuses an item that was marked sold out today, even if it is already in the customer's cart", async () => {
    mockTx.branch.findUnique.mockResolvedValueOnce({ id: "branch-1", isActive: true });
    mockTx.menuItem.findMany.mockResolvedValueOnce([
      { id: "item-1", title: "Jollof Rice Combo", basePrice: "4000.00", isAvailable: true },
    ]);
    mockTx.branchMenuItem.findMany.mockResolvedValueOnce([
      {
        branchId: "branch-1",
        menuItemId: "item-1",
        isAvailableAtBranch: true,
        soldOutUntil: new Date(Date.now() + 3600_000),
        branchPriceOverride: null,
      },
    ]);

    const res = await createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
    });
    expect(res).toEqual({
      ok: false,
      code: "ITEM_SOLD_OUT",
      message: '"Jollof Rice Combo" is sold out for today.',
      menuItemIds: ["item-1"],
    });
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
  });
  it("reports EVERY unavailable item at once, not one per attempt", async () => {
    mockTx.branch.findUnique.mockResolvedValueOnce({ id: "branch-1", isActive: true });
    mockTx.menuItem.findMany.mockResolvedValueOnce([
      { id: "a", title: "Egusi", basePrice: "2500.00", isAvailable: true },
      { id: "b", title: "Suya", basePrice: "3000.00", isAvailable: false },
      { id: "c", title: "Zobo", basePrice: "800.00", isAvailable: true },
    ]);
    mockTx.branchMenuItem.findMany.mockResolvedValueOnce([
      { branchId: "branch-1", menuItemId: "a", isAvailableAtBranch: true, soldOutUntil: new Date(Date.now() + 3600_000) },
    ]);
    const res = await createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: ["a", "b", "c"].map((id) => ({ menuItemId: id, quantity: 1, selectedModifiers: [] })),
    });
    expect(res).toMatchObject({ ok: false, code: "ITEM_UNAVAILABLE" });
    if (!res.ok) {
      expect(res.menuItemIds.sort()).toEqual(["a", "b"]);
      expect(res.message).toContain("Egusi");
      expect(res.message).toContain("Suya");
      expect(res.message).not.toContain("Zobo");
    }
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
  });

  it("returns INVALID_ORDER for malformed input instead of leaking a validation stack trace", async () => {
    const res = await createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: [],
    });
    expect(res).toMatchObject({ ok: false, code: "INVALID_ORDER" });
  });

  it("still throws on genuine bugs (so they're logged), rather than disguising them as customer errors", async () => {
    mockTx.branch.findUnique.mockRejectedValueOnce(new Error("connection reset"));
    await expect(
      createInstantOrderAction({
        branchId: "branch-1",
        fulfillmentType: FulfillmentType.PICKUP,
        items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
      })
    ).rejects.toThrow("connection reset");
  });
  describe("dine-in tables", () => {
    const base = () => {
      mockTx.branch.findUnique.mockResolvedValue({ id: "branch-1", isActive: true });
      mockTx.menuItem.findMany.mockResolvedValue([{ id: "item-1", title: "Jollof", basePrice: "4000.00", isAvailable: true }]);
      mockTx.branchMenuItem.findMany.mockResolvedValue([]);
      mockTx.instantOrder.create.mockResolvedValue({ id: "o1", orderNumber: "DF-1", totalAmount: "4000.00", status: "AWAITING_PAYMENT", paymentStatus: "PENDING" });
      mockTx.instantOrderItem.create.mockResolvedValue({});
    };
    const input = (tableId?: string) => ({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.DINE_IN,
      tableId,
      items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
    });

    it("requires a table for dine-in", async () => {
      base();
      const res = await createInstantOrderAction(input(undefined));
      expect(res).toMatchObject({ ok: false, code: "TABLE_REQUIRED" });
      expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
    });

    it("rejects a table that isn't available, with the reason, and creates nothing", async () => {
      base();
      mockTx.diningTable.findUnique.mockResolvedValue({ id: "t1", label: "Table 7", branchId: "branch-1", isActive: true });
      mockTx.instantOrder.findFirst.mockResolvedValue({ id: "other-order" });
      const res = await createInstantOrderAction(input("t1"));
      expect(res).toMatchObject({ ok: false, code: "TABLE_UNAVAILABLE" });
      if (!res.ok) expect(res.message).toContain("Table 7");
      expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
    });

    it("rejects a table from a different branch", async () => {
      base();
      mockTx.diningTable.findUnique.mockResolvedValue({ id: "t1", label: "Table 7", branchId: "OTHER", isActive: true });
      expect(await createInstantOrderAction(input("t1"))).toMatchObject({ ok: false, code: "TABLE_UNAVAILABLE" });
    });

    it("takes the table label from the table itself, never from the browser", async () => {
      base();
      mockTx.diningTable.findUnique.mockResolvedValue({ id: "t1", label: "Table 7", branchId: "branch-1", isActive: true });
      mockTx.instantOrder.findFirst.mockResolvedValue(null);
      const res = await createInstantOrderAction({ ...input("t1"), tableNumber: "Totally Fake" } as never);
      expect(res.ok).toBe(true);
      expect(mockTx.instantOrder.create.mock.calls[0][0].data).toMatchObject({ tableId: "t1", tableNumber: "Table 7" });
    });

    it("pickup and delivery orders never touch the tables", async () => {
      base();
      const res = await createInstantOrderAction({
        branchId: "branch-1",
        fulfillmentType: FulfillmentType.PICKUP,
        items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
      });
      expect(res.ok).toBe(true);
      expect(mockTx.diningTable.findUnique).not.toHaveBeenCalled();
    });
  });
});

describe("a paused branch", () => {
  const order = (extra: Record<string, unknown> = {}) =>
    createInstantOrderAction({
      branchId: "branch-1",
      fulfillmentType: FulfillmentType.PICKUP,
      items: [{ menuItemId: "item-1", quantity: 1, selectedModifiers: [] }],
      ...extra,
    } as Parameters<typeof placeOrder>[0]);

  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    mockEnabledTypes.mockResolvedValue(["DELIVERY", "PICKUP", "DINE_IN"]);
    mockTx.branch.findMany.mockResolvedValue([]);
  });

  it("a full stop refuses the order with the note and when we're back, and charges nothing", async () => {
    const back = new Date(Date.now() + 20 * 3_600_000);
    mockTx.branch.findUnique.mockResolvedValueOnce({ id: "branch-1", isActive: true, pauseMode: "STOP", pausedUntil: back, pauseNote: "We're resting today." });
    const res = await order();
    expect(res).toMatchObject({ ok: false, code: "BRANCH_CLOSED" });
    if (!res.ok) {
      expect(res.message).toContain("We're resting today.");
      expect(res.message).toContain("We're back");
    }
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
  });

  it("a pause that takes orders for later needs the customer to agree to the later time", async () => {
    const back = new Date(Date.now() + 20 * 3_600_000);
    mockTx.branch.findUnique.mockResolvedValueOnce({ id: "branch-1", isActive: true, pauseMode: "LATER", pausedUntil: back });
    expect(await order()).toMatchObject({ ok: false, code: "KITCHEN_CLOSED" });
    expect(mockTx.instantOrder.create).not.toHaveBeenCalled();
  });

  it("a pause that takes orders for later books the order for when it ends", async () => {
    const back = new Date(Date.now() + 20 * 3_600_000);
    mockTx.branch.findUnique.mockResolvedValue({ id: "branch-1", name: "Main", isActive: true, pauseMode: "LATER", pausedUntil: back });
    mockTx.menuItem.findMany.mockResolvedValueOnce([{ id: "item-1", title: "Jollof Rice", basePrice: "2000.00", isAvailable: true, modifierGroups: [], category: { slug: "rice" } }]);
    mockTx.branchMenuItem.findMany.mockResolvedValueOnce([]);
    mockTx.instantOrder.create.mockResolvedValueOnce({ id: "o1", orderNumber: "DF-1", totalAmount: "2000.00", status: "AWAITING_PAYMENT", paymentStatus: "PENDING" });
    mockTx.instantOrderItem.create.mockResolvedValue({ id: "i1" });

    const res = await order({ when: "later" });
    expect(res).toMatchObject({ ok: true });
    const data = mockTx.instantOrder.create.mock.calls[0][0].data;
    expect(data.scheduledFor).toEqual(back); // open all day, so it starts the moment the pause ends
  });
});
