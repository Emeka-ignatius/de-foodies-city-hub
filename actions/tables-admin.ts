"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { createTable, createTableRange, deleteTable, freeTable, updateTable } from "../lib/tables-service";

async function requireAdmin() {
  const session = await auth();
  const user = session?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) {
    throw new UserFacingError("Only admins can manage tables.");
  }
  return user;
}

const refresh = () => revalidatePath("/admin/tables");

export async function createTableAction(branchId: string, label: string, seats: number) {
  return guard(async () => {
    await requireAdmin();
    await createTable(branchId, label, seats);
    refresh();
  });
}

export async function createTableRangeAction(branchId: string, prefix: string, from: number, to: number, seats: number) {
  return guard(async () => {
    await requireAdmin();
    const r = await createTableRange(branchId, prefix, from, to, seats);
    refresh();
    return r;
  });
}

export async function updateTableAction(id: string, patch: { label?: string; seats?: number; isActive?: boolean }) {
  return guard(async () => {
    await requireAdmin();
    await updateTable(id, patch);
    refresh();
  });
}

export async function deleteTableAction(id: string) {
  return guard(async () => {
    await requireAdmin();
    const r = await deleteTable(id);
    refresh();
    return r;
  });
}

export async function freeTableAction(tableId: string) {
  return guard(async () => {
    const user = await requireAdmin();
    const r = await freeTable(tableId, { id: user.id, role: user.role });
    refresh();
    return r;
  });
}
