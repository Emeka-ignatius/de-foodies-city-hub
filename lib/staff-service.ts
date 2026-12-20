import { z } from "zod";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { createPasswordLink } from "./password-links";
import { appUrl, sendStaffInviteEmail } from "./mail";

export type AssignableRole = "SYSTEM_ADMIN" | "ADMIN" | "KITCHEN_STAFF" | "DELIVERY_AGENT" | "CUSTOMER";
export interface Actor { id: string; role: string }

export const ROLE_LABEL: Record<string, string> = {
  SYSTEM_ADMIN: "System Admin",
  ADMIN: "Admin",
  KITCHEN_STAFF: "Kitchen Staff",
  DELIVERY_AGENT: "Delivery Agent",
  CUSTOMER: "Customer",
};

const INVITE_TTL_MS = 3 * 24 * 60 * 60 * 1000;

/** A System Admin manages everyone; an Admin manages kitchen and delivery staff only (never other admins). */
export function canManageRole(actorRole: string, target: string): boolean {
  if (actorRole === "SYSTEM_ADMIN") return true;
  if (actorRole === "ADMIN") return target === "KITCHEN_STAFF" || target === "DELIVERY_AGENT" || target === "CUSTOMER";
  return false;
}

export async function listStaff() {
  const rows = await db.user.findMany({
    where: { role: { not: "CUSTOMER" } },
    orderBy: [{ role: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, phone: true, role: true, isActive: true, password: true, createdAt: true, branchId: true },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name ?? "",
    email: r.email,
    phone: r.phone ?? "",
    role: r.role as AssignableRole,
    isActive: r.isActive,
    /** Added but hasn't chosen a password yet */
    pendingInvite: !r.password,
    /** The branch they work at (they only see its orders); null = every branch */
    branchId: r.branchId,
    createdAt: r.createdAt.toISOString(),
  }));
}
export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number];

async function loadTarget(userId: string) {
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, role: true, isActive: true, password: true } });
  if (!u) throw new UserFacingError("That person wasn't found.");
  return u;
}

/** Never leave the business without anyone who can sign in as System Admin. */
async function assertNotLastSystemAdmin(target: { id: string; role: string; isActive: boolean }) {
  if (target.role !== "SYSTEM_ADMIN" || !target.isActive) return;
  const others = await db.user.count({ where: { role: "SYSTEM_ADMIN", isActive: true, NOT: { id: target.id } } });
  if (others === 0) throw new UserFacingError("There must always be at least one active System Admin.");
}

async function sendInvite(user: { id: string; email: string; name: string | null }, role: string) {
  const token = await createPasswordLink(user.id, INVITE_TTL_MS);
  const url = `${appUrl()}/reset-password?token=${token}`;
  const emailed = await sendStaffInviteEmail(user.email, user.name, ROLE_LABEL[role] ?? role, url);
  // If the email couldn't go out, hand the link back so the admin can send it themselves.
  return { emailed, inviteUrl: emailed ? undefined : url };
}

const AddSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  name: z.string().trim().min(1, "Enter their name.").max(80, "That name is too long."),
  role: z.enum(["SYSTEM_ADMIN", "ADMIN", "KITCHEN_STAFF", "DELIVERY_AGENT"]),
});

export async function addStaff(actor: Actor, input: { email: string; name: string; role: string }) {
  const parsed = AddSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  const { email, name, role } = parsed.data;
  if (!canManageRole(actor.role, role)) throw new UserFacingError(`Only a System Admin can add a ${ROLE_LABEL[role]}.`);

  const existing = await db.user.findUnique({ where: { email }, select: { id: true, name: true, role: true, password: true } });
  if (existing) {
    if (existing.role !== "CUSTOMER") throw new UserFacingError("That person is already on the team.");
    // A customer with this email: give them the role. They keep their own password.
    await db.user.update({ where: { id: existing.id }, data: { role: role as never, isActive: true } });
    return { created: false, emailed: false, inviteUrl: undefined as string | undefined };
  }

  const user = await db.user.create({ data: { email, name, role: role as never, password: null } });
  const invite = await sendInvite(user, role);
  return { created: true, ...invite };
}

export async function changeStaffRole(actor: Actor, userId: string, role: string) {
  if (!(["SYSTEM_ADMIN", "ADMIN", "KITCHEN_STAFF", "DELIVERY_AGENT", "CUSTOMER"] as string[]).includes(role)) throw new UserFacingError("Choose a valid role.");
  if (userId === actor.id) throw new UserFacingError("You can't change your own role.");
  const target = await loadTarget(userId);
  if (!canManageRole(actor.role, target.role) || !canManageRole(actor.role, role)) {
    throw new UserFacingError("Only a System Admin can change an Admin's role or make someone an Admin.");
  }
  if (role !== "SYSTEM_ADMIN") await assertNotLastSystemAdmin(target);
  await db.user.update({ where: { id: userId }, data: { role: role as never } });
}

/** Switch someone off (or back on). They are signed out of staff pages on their next request. */
export async function setStaffActive(actor: Actor, userId: string, active: boolean) {
  if (userId === actor.id) throw new UserFacingError("You can't switch off your own account.");
  const target = await loadTarget(userId);
  if (!canManageRole(actor.role, target.role)) throw new UserFacingError("Only a System Admin can switch off an Admin.");
  if (!active) await assertNotLastSystemAdmin(target);
  await db.user.update({ where: { id: userId }, data: { isActive: active } });
}

/** Link someone to one branch (they then see only its orders), or to none (every branch). */
export async function setStaffBranch(actor: Actor, userId: string, branchId: string | null) {
  const target = await loadTarget(userId);
  if (!canManageRole(actor.role, target.role)) throw new UserFacingError("Only a System Admin can do that for an Admin.");
  if (target.role === "CUSTOMER") throw new UserFacingError("That person isn't on the team.");
  if (branchId && !(await db.branch.findUnique({ where: { id: branchId }, select: { id: true } }))) throw new UserFacingError("That branch wasn't found.");
  await db.user.update({ where: { id: userId }, data: { branchId: branchId || null } });
}

export async function resendStaffInvite(actor: Actor, userId: string) {
  const target = await loadTarget(userId);
  if (!canManageRole(actor.role, target.role)) throw new UserFacingError("Only a System Admin can do that for an Admin.");
  if (target.role === "CUSTOMER") throw new UserFacingError("That person isn't on the team.");
  return sendInvite(target, target.role);
}
