import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb, mockChange } = vi.hoisted(() => ({
  mockDb: {
    branch: { findUnique: vi.fn() },
    diningTable: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      createMany: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    instantOrder: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
  },
  mockChange: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/order-service", () => ({ changeOrderStatus: (...a: unknown[]) => mockChange(...a) }));

import {
  assertTableOrderable,
  createTable,
  createTableRange,
  deleteTable,
  freeTable,
  getTablesForCustomer,
  occupyingOrdersWhere,
  updateTable,
} from "../../lib/tables-service";

const NOW = new Date("2026-11-02T12:00:00Z");

describe("what counts as occupying a table", () => {
  const where = occupyingOrdersWhere(NOW) as any;
  const [active, paying] = where.OR;

  it("only dine-in orders that are assigned a table", () => {
    expect(where.fulfillmentType).toBe("DINE_IN");
    expect(where.tableId).toEqual({ not: null });
  });

  it("confirmed, preparing and ready orders hold the table; served and cancelled ones do not", () => {
    expect(active.status.in.sort()).toEqual(["CONFIRMED", "PREPARING", "READY"]);
    expect(active.status.in).not.toContain("DELIVERED");
    expect(active.status.in).not.toContain("CANCELLED");
  });

  it("an unpaid order only holds the table for 15 minutes (an abandoned checkout must not lock it)", () => {
    expect(paying.status).toBe("AWAITING_PAYMENT");
    expect(NOW.getTime() - paying.createdAt.gte.getTime()).toBe(15 * 60_000);
  });

  it("a forgotten order stops holding the table after 4 hours", () => {
    expect(NOW.getTime() - active.createdAt.gte.getTime()).toBe(4 * 3600_000);
  });
});

describe("tables a customer sees", () => {
  beforeEach(() => vi.clearAllMocks());

  it("marks free, in-use and the customer's own table", async () => {
    mockDb.diningTable.findMany.mockResolvedValue([
      { id: "t1", label: "Table 1", seats: 2 },
      { id: "t2", label: "Table 2", seats: 4 },
      { id: "t3", label: "Table 3", seats: 4 },
    ]);
    mockDb.instantOrder.findMany.mockResolvedValue([
      { tableId: "t2", userId: "someone-else" },
      { tableId: "t3", userId: "me" },
    ]);
    const list = await getTablesForCustomer("b1", "me");
    expect(list.map((t) => [t.label, t.state])).toEqual([
      ["Table 1", "available"],
      ["Table 2", "occupied"],
      ["Table 3", "yours"],
    ]);
  });

  it("a table shared by two parties is in use for me even if one of them is me", async () => {
    mockDb.diningTable.findMany.mockResolvedValue([{ id: "t1", label: "Table 1", seats: 2 }]);
    mockDb.instantOrder.findMany.mockResolvedValue([
      { tableId: "t1", userId: "me" },
      { tableId: "t1", userId: "other" },
    ]);
    expect((await getTablesForCustomer("b1", "me"))[0].state).toBe("occupied");
  });

  it("only asks for active tables at that branch", async () => {
    mockDb.diningTable.findMany.mockResolvedValue([]);
    mockDb.instantOrder.findMany.mockResolvedValue([]);
    await getTablesForCustomer("b1", null);
    expect(mockDb.diningTable.findMany.mock.calls[0][0].where).toEqual({ branchId: "b1", isActive: true });
  });
});

describe("assertTableOrderable (checked on the server when the order is placed)", () => {
  beforeEach(() => vi.clearAllMocks());
  const tx = mockDb as never;

  it("rejects a table that doesn't exist, is switched off, or belongs to another branch", async () => {
    mockDb.diningTable.findUnique.mockResolvedValueOnce(null);
    expect(await assertTableOrderable(tx, { tableId: "nope", branchId: "b1" })).toMatchObject({ ok: false });

    mockDb.diningTable.findUnique.mockResolvedValueOnce({ id: "t1", label: "Table 1", branchId: "b1", isActive: false });
    expect(await assertTableOrderable(tx, { tableId: "t1", branchId: "b1" })).toMatchObject({ ok: false });

    mockDb.diningTable.findUnique.mockResolvedValueOnce({ id: "t1", label: "Table 1", branchId: "OTHER", isActive: true });
    expect(await assertTableOrderable(tx, { tableId: "t1", branchId: "b1" })).toMatchObject({ ok: false });
  });

  it("rejects a table in use by another party, naming it", async () => {
    mockDb.diningTable.findUnique.mockResolvedValue({ id: "t1", label: "Table 7", branchId: "b1", isActive: true });
    mockDb.instantOrder.findFirst.mockResolvedValue({ id: "o1" });
    const r = await assertTableOrderable(tx, { tableId: "t1", branchId: "b1", userId: "me" });
    expect(r).toEqual({ ok: false, error: "Table 7 is in use right now. Please choose another table." });
    // the check excludes the customer's own orders, so they can keep ordering at their own table
    expect(mockDb.instantOrder.findFirst.mock.calls[0][0].where.NOT).toEqual({ userId: "me" });
  });

  it("returns the table (with its label) when it is free", async () => {
    mockDb.diningTable.findUnique.mockResolvedValue({ id: "t1", label: "Table 7", branchId: "b1", isActive: true });
    mockDb.instantOrder.findFirst.mockResolvedValue(null);
    expect(await assertTableOrderable(tx, { tableId: "t1", branchId: "b1", userId: "me" })).toEqual({
      ok: true,
      table: { id: "t1", label: "Table 7" },
    });
  });
});

describe("admin table management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.branch.findUnique.mockResolvedValue({ id: "b1" });
    mockDb.diningTable.findUnique.mockResolvedValue(null);
    mockDb.diningTable.count.mockResolvedValue(0);
  });

  it("validates names and seats with readable messages", async () => {
    await expect(createTable("b1", "   ", 4)).rejects.toThrow("Give the table a name");
    await expect(createTable("b1", "x".repeat(31), 4)).rejects.toThrow("too long");
    await expect(createTable("b1", "Table 1", 0)).rejects.toThrow("Seats must be");
    await expect(createTable("b1", "Table 1", 2.5)).rejects.toThrow("Seats must be");
  });

  it("won't create a duplicate name at the same branch, even with different spacing", async () => {
    mockDb.diningTable.findUnique.mockResolvedValue({ id: "t1" });
    await expect(createTable("b1", "  Table   1 ", 4)).rejects.toThrow("already a table called “Table 1”");
  });

  it("adds a range and skips names that already exist", async () => {
    mockDb.diningTable.findMany.mockResolvedValue([{ label: "Table 2" }]);
    const r = await createTableRange("b1", "Table", 1, 3, 4);
    expect(r).toEqual({ created: 2, skipped: 1 });
    expect(mockDb.diningTable.createMany.mock.calls[0][0].data.map((d: any) => d.label)).toEqual(["Table 1", "Table 3"]);
  });

  it("rejects silly ranges", async () => {
    await expect(createTableRange("b1", "Table", 5, 1, 4)).rejects.toThrow("valid range");
    await expect(createTableRange("b1", "Table", 1, 500, 4)).rejects.toThrow("up to 100");
  });

  it("renaming to an existing name is refused", async () => {
    mockDb.diningTable.findUnique
      .mockResolvedValueOnce({ id: "t1", branchId: "b1", label: "Table 1" }) // the table
      .mockResolvedValueOnce({ id: "t2" }); // the clash
    await expect(updateTable("t1", { label: "Table 2" })).rejects.toThrow("already a table called");
  });

  it("a table with order history is hidden, not deleted (past orders keep their label)", async () => {
    mockDb.instantOrder.count.mockResolvedValue(3);
    expect(await deleteTable("t1")).toEqual({ deactivatedOnly: true });
    expect(mockDb.diningTable.update).toHaveBeenCalledWith({ where: { id: "t1" }, data: { isActive: false } });
    expect(mockDb.diningTable.delete).not.toHaveBeenCalled();
  });

  it("a table that was never used is really deleted", async () => {
    mockDb.instantOrder.count.mockResolvedValue(0);
    expect(await deleteTable("t1")).toEqual({ deactivatedOnly: false });
    expect(mockDb.diningTable.delete).toHaveBeenCalledWith({ where: { id: "t1" } });
  });

  it("freeing a table serves paid orders and cancels unpaid holds (never pretends an unpaid order was served)", async () => {
    mockDb.instantOrder.findMany.mockResolvedValue([
      { id: "paid", status: "READY" },
      { id: "unpaid", status: "AWAITING_PAYMENT" },
    ]);
    const r = await freeTable("t1", { id: "admin", role: "ADMIN" as never });
    expect(r.freed).toBe(2);
    expect(mockChange).toHaveBeenCalledWith(expect.objectContaining({ orderId: "paid", to: "DELIVERED" }));
    expect(mockChange).toHaveBeenCalledTimes(1);
    expect(mockDb.instantOrder.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: "unpaid" }, data: { status: "CANCELLED" } });
  });
});
