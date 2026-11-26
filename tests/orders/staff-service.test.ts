import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb, mockInvite } = vi.hoisted(() => ({
  mockDb: {
    user: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn(), count: vi.fn() },
    passwordResetToken: { deleteMany: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
  mockInvite: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
vi.mock("../../lib/mail", () => ({ appUrl: () => "https://x.test", sendStaffInviteEmail: mockInvite }));

import { addStaff, canManageRole, changeStaffRole, setStaffActive } from "../../lib/staff-service";

const sys = { id: "sys", role: "SYSTEM_ADMIN" };
const admin = { id: "adm", role: "ADMIN" };

beforeEach(() => {
  vi.clearAllMocks();
  mockInvite.mockResolvedValue(true);
});

describe("who can manage which role", () => {
  it("a system admin manages everyone; an admin only kitchen and delivery staff", () => {
    for (const r of ["SYSTEM_ADMIN", "ADMIN", "KITCHEN_STAFF", "DELIVERY_AGENT"]) expect(canManageRole("SYSTEM_ADMIN", r)).toBe(true);
    expect(canManageRole("ADMIN", "KITCHEN_STAFF")).toBe(true);
    expect(canManageRole("ADMIN", "DELIVERY_AGENT")).toBe(true);
    expect(canManageRole("ADMIN", "ADMIN")).toBe(false);
    expect(canManageRole("ADMIN", "SYSTEM_ADMIN")).toBe(false);
    expect(canManageRole("KITCHEN_STAFF", "KITCHEN_STAFF")).toBe(false);
    expect(canManageRole("CUSTOMER", "KITCHEN_STAFF")).toBe(false);
  });
});

describe("adding staff", () => {
  it("creates the account with no password and emails a setup link", async () => {
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.user.create.mockResolvedValue({ id: "u1", email: "k@x.com", name: "Kay" });
    const r = await addStaff(admin, { email: " K@X.com ", name: "Kay", role: "KITCHEN_STAFF" });
    expect(mockDb.user.create.mock.calls[0][0].data).toMatchObject({ email: "k@x.com", role: "KITCHEN_STAFF", password: null });
    expect(r).toMatchObject({ created: true, emailed: true });
    expect(r.inviteUrl).toBeUndefined();
    expect(mockInvite.mock.calls[0][3]).toMatch(/^https:\/\/x\.test\/reset-password\?token=[0-9a-f]{64}$/);
  });

  it("hands the link back when the email can't be sent, so the admin can pass it on", async () => {
    mockDb.user.findUnique.mockResolvedValue(null);
    mockDb.user.create.mockResolvedValue({ id: "u1", email: "k@x.com", name: "Kay" });
    mockInvite.mockResolvedValue(false);
    const r = await addStaff(admin, { email: "k@x.com", name: "Kay", role: "DELIVERY_AGENT" });
    expect(r.emailed).toBe(false);
    expect(r.inviteUrl).toContain("/reset-password?token=");
  });

  it("an admin can't create another admin", async () => {
    await expect(addStaff(admin, { email: "a@x.com", name: "A", role: "ADMIN" })).rejects.toThrow("Only a System Admin");
    expect(mockDb.user.create).not.toHaveBeenCalled();
  });

  it("upgrades an existing customer without touching their password", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "c1", role: "CUSTOMER", password: "hash" });
    const r = await addStaff(admin, { email: "c@x.com", name: "C", role: "KITCHEN_STAFF" });
    expect(r.created).toBe(false);
    expect(mockDb.user.update.mock.calls[0][0].data).toEqual({ role: "KITCHEN_STAFF", isActive: true });
    expect(mockDb.user.create).not.toHaveBeenCalled();
  });

  it("refuses someone who is already on the team, and bad input", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "k1", role: "KITCHEN_STAFF" });
    await expect(addStaff(admin, { email: "k@x.com", name: "K", role: "KITCHEN_STAFF" })).rejects.toThrow("already on the team");
    await expect(addStaff(admin, { email: "nope", name: "K", role: "KITCHEN_STAFF" })).rejects.toThrow("valid email");
    await expect(addStaff(admin, { email: "k@x.com", name: "", role: "KITCHEN_STAFF" })).rejects.toThrow("their name");
  });
});

describe("changing roles and switching people off", () => {
  it("you can't change or switch off yourself", async () => {
    await expect(changeStaffRole(sys, "sys", "KITCHEN_STAFF")).rejects.toThrow("your own role");
    await expect(setStaffActive(sys, "sys", false)).rejects.toThrow("your own account");
  });

  it("an admin can't touch another admin or a system admin", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "o", role: "ADMIN", isActive: true });
    await expect(setStaffActive(admin, "o", false)).rejects.toThrow("Only a System Admin");
    await expect(changeStaffRole(admin, "o", "KITCHEN_STAFF")).rejects.toThrow("Only a System Admin");
  });

  it("an admin can't promote a cook to admin", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "k", role: "KITCHEN_STAFF", isActive: true });
    await expect(changeStaffRole(admin, "k", "ADMIN")).rejects.toThrow("Only a System Admin");
  });

  it("the last active system admin can't be demoted or switched off", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "s2", role: "SYSTEM_ADMIN", isActive: true });
    mockDb.user.count.mockResolvedValue(0);
    await expect(changeStaffRole(sys, "s2", "ADMIN")).rejects.toThrow("at least one active System Admin");
    await expect(setStaffActive(sys, "s2", false)).rejects.toThrow("at least one active System Admin");
    mockDb.user.count.mockResolvedValue(1);
    await setStaffActive(sys, "s2", false);
    expect(mockDb.user.update).toHaveBeenCalledWith({ where: { id: "s2" }, data: { isActive: false } });
  });

  it("removing someone from the team makes them a plain customer", async () => {
    mockDb.user.findUnique.mockResolvedValue({ id: "k", role: "KITCHEN_STAFF", isActive: true });
    await changeStaffRole(admin, "k", "CUSTOMER");
    expect(mockDb.user.update).toHaveBeenCalledWith({ where: { id: "k" }, data: { role: "CUSTOMER" } });
  });
});
