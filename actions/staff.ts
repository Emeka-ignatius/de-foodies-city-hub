"use server";

import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { addStaff, changeStaffRole, resendStaffInvite, setStaffActive, setStaffBranch } from "../lib/staff-service";

async function requireAdmin() {
  const user = (await auth())?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) throw new UserFacingError("Only admins can manage staff.");
  return { id: user.id, role: user.role as string };
}

const run = <T>(fn: (actor: { id: string; role: string }) => Promise<T>) =>
  guard(async () => {
    const r = await fn(await requireAdmin());
    revalidatePath("/admin/staff");
    return r;
  });

export async function addStaffAction(input: { email: string; name: string; role: string }) {
  return run((a) => addStaff(a, input));
}
export async function changeStaffRoleAction(userId: string, role: string) {
  return run((a) => changeStaffRole(a, userId, role));
}
export async function setStaffActiveAction(userId: string, active: boolean) {
  return run((a) => setStaffActive(a, userId, active));
}
export async function setStaffBranchAction(userId: string, branchId: string | null) {
  return run((a) => setStaffBranch(a, userId, typeof branchId === "string" && branchId ? branchId : null));
}
export async function resendStaffInviteAction(userId: string) {
  return run((a) => resendStaffInvite(a, userId));
}
