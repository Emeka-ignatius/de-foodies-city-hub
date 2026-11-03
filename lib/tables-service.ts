import { FulfillmentStatus, FulfillmentType, Prisma, Role } from "@prisma/client";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { changeOrderStatus } from "./order-service";

/** A table stays held this long while its customer is paying (then it frees up again if they never finish). */
export const PAYMENT_HOLD_MINUTES = 15;
/** Safety net: a dine-in order older than this no longer holds a table, even if nobody marked it served. */
export const OCCUPANCY_MAX_HOURS = 4;

/**
 * Orders that currently occupy a table: being paid for (briefly), or confirmed through ready-to-serve.
 * Served / cancelled / abandoned orders free it.
 */
export function occupyingOrdersWhere(now = new Date()): Prisma.InstantOrderWhereInput {
  const maxAge = new Date(now.getTime() - OCCUPANCY_MAX_HOURS * 3600_000);
  const holdSince = new Date(now.getTime() - PAYMENT_HOLD_MINUTES * 60_000);
  return {
    fulfillmentType: FulfillmentType.DINE_IN,
    tableId: { not: null },
    OR: [
      {
        status: { in: [FulfillmentStatus.CONFIRMED, FulfillmentStatus.PREPARING, FulfillmentStatus.READY] },
        createdAt: { gte: maxAge },
      },
      { status: FulfillmentStatus.AWAITING_PAYMENT, createdAt: { gte: holdSince } },
    ],
  };
}

export type TableState = "available" | "occupied" | "yours";

/** What a dine-in customer sees: active tables, with who can sit where. */
export async function getTablesForCustomer(branchId: string, viewerId?: string | null) {
  const [tables, occupying] = await Promise.all([
    db.diningTable.findMany({
      where: { branchId, isActive: true },
      orderBy: [{ sortOrder: "asc" }, { label: "asc" }],
    }),
    db.instantOrder.findMany({
      where: { ...occupyingOrdersWhere(), branchId },
      select: { tableId: true, userId: true },
    }),
  ]);

  return tables.map((t) => {
    const here = occupying.filter((o) => o.tableId === t.id);
    // The same customer can keep ordering at their own table; anyone else is locked out while it's in use.
    const state: TableState =
      here.length === 0 ? "available" : viewerId && here.every((o) => o.userId === viewerId) ? "yours" : "occupied";
    return { id: t.id, label: t.label, seats: t.seats, state };
  });
}

/**
 * Used inside the order transaction. Returns the table (so the order can snapshot its label) or throws a
 * message the customer can act on.
 */
export async function assertTableOrderable(
  tx: Pick<typeof db, "diningTable" | "instantOrder">,
  opts: { tableId: string; branchId: string; userId?: string | null; now?: Date }
): Promise<{ ok: true; table: { id: string; label: string } } | { ok: false; error: string }> {
  const table = await tx.diningTable.findUnique({ where: { id: opts.tableId } });
  if (!table || !table.isActive || table.branchId !== opts.branchId) return { ok: false, error: "That table isn't available. Please choose another." };

  const taken = await tx.instantOrder.findFirst({
    where: {
      ...occupyingOrdersWhere(opts.now),
      tableId: table.id,
      // Their own earlier order at this table doesn't block them.
      ...(opts.userId ? { NOT: { userId: opts.userId } } : {}),
    },
    select: { id: true },
  });
  if (taken) return { ok: false, error: `${table.label} is in use right now. Please choose another table.` };

  return { ok: true, table: { id: table.id, label: table.label } };
}

// ───────────────────────── admin ─────────────────────────

export async function getTablesForAdmin(branchId: string) {
  const [tables, occupying] = await Promise.all([
    db.diningTable.findMany({ where: { branchId }, orderBy: [{ sortOrder: "asc" }, { label: "asc" }] }),
    db.instantOrder.findMany({
      where: { ...occupyingOrdersWhere(), branchId },
      select: { id: true, orderNumber: true, status: true, tableId: true },
    }),
  ]);
  return tables.map((t) => {
    const orders = occupying.filter((o) => o.tableId === t.id);
    return {
      id: t.id,
      label: t.label,
      seats: t.seats,
      isActive: t.isActive,
      occupiedBy: orders.map((o) => ({ id: o.id, orderNumber: o.orderNumber, status: o.status as string })),
    };
  });
}

const cleanLabel = (raw: string) => raw.trim().replace(/\s+/g, " ");

function validateLabel(label: string) {
  if (!label) throw new UserFacingError("Give the table a name, like “Table 7”.");
  if (label.length > 30) throw new UserFacingError("That name is too long (30 characters max).");
}

function validateSeats(seats: number) {
  if (!Number.isInteger(seats) || seats < 1 || seats > 50) throw new UserFacingError("Seats must be a whole number from 1 to 50.");
}

async function assertBranch(branchId: string) {
  const b = await db.branch.findUnique({ where: { id: branchId }, select: { id: true } });
  if (!b) throw new UserFacingError("Branch not found");
}

export async function createTable(branchId: string, rawLabel: string, seats: number) {
  const label = cleanLabel(rawLabel);
  validateLabel(label);
  validateSeats(seats);
  await assertBranch(branchId);
  const exists = await db.diningTable.findUnique({ where: { branchId_label: { branchId, label } } });
  if (exists) throw new UserFacingError(`There is already a table called “${label}” at this branch.`);
  const count = await db.diningTable.count({ where: { branchId } });
  return db.diningTable.create({ data: { branchId, label, seats, sortOrder: count } });
}

/** e.g. prefix "Table", 1 to 10 → Table 1 … Table 10. Existing names are skipped, not duplicated. */
export async function createTableRange(branchId: string, prefix: string, from: number, to: number, seats: number) {
  validateSeats(seats);
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from) throw new UserFacingError("Enter a valid range, like 1 to 10.");
  if (to - from + 1 > 100) throw new UserFacingError("Add up to 100 tables at a time.");
  const p = cleanLabel(prefix);
  await assertBranch(branchId);

  const labels = Array.from({ length: to - from + 1 }, (_, i) => cleanLabel(`${p} ${from + i}`));
  labels.forEach(validateLabel);

  const existing = await db.diningTable.findMany({ where: { branchId, label: { in: labels } }, select: { label: true } });
  const taken = new Set(existing.map((e) => e.label));
  const toCreate = labels.filter((l) => !taken.has(l));
  const start = await db.diningTable.count({ where: { branchId } });
  if (toCreate.length) {
    await db.diningTable.createMany({
      data: toCreate.map((label, i) => ({ branchId, label, seats, sortOrder: start + i })),
    });
  }
  return { created: toCreate.length, skipped: labels.length - toCreate.length };
}

export async function updateTable(id: string, patch: { label?: string; seats?: number; isActive?: boolean }) {
  const table = await db.diningTable.findUnique({ where: { id } });
  if (!table) throw new UserFacingError("Table not found");

  const data: { label?: string; seats?: number; isActive?: boolean } = {};
  if (patch.label !== undefined) {
    const label = cleanLabel(patch.label);
    validateLabel(label);
    if (label !== table.label) {
      const clash = await db.diningTable.findUnique({ where: { branchId_label: { branchId: table.branchId, label } } });
      if (clash) throw new UserFacingError(`There is already a table called “${label}” at this branch.`);
    }
    data.label = label;
  }
  if (patch.seats !== undefined) {
    validateSeats(patch.seats);
    data.seats = patch.seats;
  }
  if (patch.isActive !== undefined) data.isActive = patch.isActive;
  await db.diningTable.update({ where: { id }, data });
}

/** A table with order history is deactivated instead (its past orders keep their label either way). */
export async function deleteTable(id: string) {
  const used = await db.instantOrder.count({ where: { tableId: id } });
  if (used > 0) {
    await db.diningTable.update({ where: { id }, data: { isActive: false } });
    return { deactivatedOnly: true };
  }
  await db.diningTable.delete({ where: { id } });
  return { deactivatedOnly: false };
}

/** Admin override for a table stuck "in use": serves the orders holding it. */
export async function freeTable(tableId: string, actor: { id: string; role: Role }) {
  const orders = await db.instantOrder.findMany({
    where: { ...occupyingOrdersWhere(), tableId },
    select: { id: true, status: true },
  });
  for (const o of orders) {
    if (o.status === FulfillmentStatus.AWAITING_PAYMENT) {
      // Never paid for: cancel the unpaid hold rather than pretending it was served.
      await db.instantOrder.updateMany({ where: { id: o.id, status: FulfillmentStatus.AWAITING_PAYMENT }, data: { status: FulfillmentStatus.CANCELLED } });
    } else {
      await changeOrderStatus({ orderId: o.id, to: FulfillmentStatus.DELIVERED, role: actor.role, userId: actor.id, note: "Table freed by admin" });
    }
  }
  return { freed: orders.length };
}
