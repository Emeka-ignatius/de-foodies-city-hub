import { describe, it, expect, vi, beforeEach } from "vitest";

const { mockDb, mockMail } = vi.hoisted(() => ({
  mockDb: {
    user: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    emailVerification: { deleteMany: vi.fn() },
    passwordResetToken: {
      findFirst: vi.fn(),
      findUnique: vi.fn(),
      deleteMany: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  },
  mockMail: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ db: mockDb }));
const { linkGuestOrders } = vi.hoisted(() => ({ linkGuestOrders: vi.fn() }));
vi.mock("../../lib/guest-account", () => ({ linkGuestOrders }));
vi.mock("../../lib/mail", () => ({
  appUrl: () => "http://app.test",
  sendPasswordResetEmail: (...a: unknown[]) => mockMail(...a),
}));

import { requestPasswordResetAction, resetPasswordAction } from "../../actions/password-reset";

describe("requestPasswordResetAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns success without emailing when the account does not exist", async () => {
    mockDb.user.findUnique.mockResolvedValueOnce(null);
    expect(await requestPasswordResetAction("nobody@x.com")).toEqual({ success: true });
    expect(mockMail).not.toHaveBeenCalled();
  });

  it("stores only a hash and emails the raw token link", async () => {
    mockDb.user.findUnique.mockResolvedValueOnce({ id: "u1", email: "a@x.com" });
    mockDb.passwordResetToken.findFirst.mockResolvedValueOnce(null);
    await requestPasswordResetAction("A@x.com");

    const stored = mockDb.passwordResetToken.create.mock.calls[0][0].data.tokenHash as string;
    const link = mockMail.mock.calls[0][1] as string;
    const raw = link.split("token=")[1];
    expect(link.startsWith("http://app.test/reset-password?token=")).toBe(true);
    expect(stored).not.toBe(raw);
    expect(stored).toHaveLength(64);
  });

  it("does not send again inside the cooldown window", async () => {
    mockDb.user.findUnique.mockResolvedValueOnce({ id: "u1", email: "a@x.com" });
    mockDb.passwordResetToken.findFirst.mockResolvedValueOnce({ id: "t" });
    await requestPasswordResetAction("a@x.com");
    expect(mockMail).not.toHaveBeenCalled();
  });
});

describe("resetPasswordAction", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects short passwords", async () => {
    const res = await resetPasswordAction("tok", "123");
    expect(res.success).toBe(false);
  });

  it("rejects unknown, used and expired tokens", async () => {
    for (const rec of [
      null,
      { userId: "u1", usedAt: new Date(), expiresAt: new Date(Date.now() + 1e6) },
      { userId: "u1", usedAt: null, expiresAt: new Date(Date.now() - 1000) },
    ]) {
      mockDb.passwordResetToken.findUnique.mockResolvedValueOnce(rec);
      const res = await resetPasswordAction("tok", "newpassw0rd");
      expect(res).toEqual({ success: false, error: "This reset link is invalid or has expired." });
    }
    expect(mockDb.user.update).not.toHaveBeenCalled();
  });

  it("sets a bcrypt hash and burns all tokens on a valid token", async () => {
    mockDb.passwordResetToken.findUnique.mockResolvedValueOnce({
      userId: "u1",
      usedAt: null,
      expiresAt: new Date(Date.now() + 1e6),
    });
    const res = await resetPasswordAction("tok", "newpassw0rd");
    expect(res.success).toBe(true);
    const pw = mockDb.user.update.mock.calls[0][0].data.password as string;
    expect(pw).not.toBe("newpassw0rd");
    expect(pw.startsWith("$2")).toBe(true);
    expect(mockDb.passwordResetToken.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
  });

  it("proves email ownership: marks the email confirmed (if not already) and links guest orders", async () => {
    mockDb.passwordResetToken.findUnique.mockResolvedValueOnce({ userId: "u1", usedAt: null, expiresAt: new Date(Date.now() + 1e6) });
    mockDb.user.findUnique.mockResolvedValueOnce({ id: "u1", email: "a@x.com" });
    await resetPasswordAction("tok", "newpassw0rd");
    expect(mockDb.user.updateMany).toHaveBeenCalledWith({ where: { id: "u1", emailVerifiedAt: null }, data: { emailVerifiedAt: expect.any(Date) } });
    expect(linkGuestOrders).toHaveBeenCalledWith({ id: "u1", email: "a@x.com" });
  });

  it("a failure while linking orders never breaks the reset", async () => {
    mockDb.passwordResetToken.findUnique.mockResolvedValueOnce({ userId: "u1", usedAt: null, expiresAt: new Date(Date.now() + 1e6) });
    mockDb.user.findUnique.mockResolvedValueOnce({ id: "u1", email: "a@x.com" });
    linkGuestOrders.mockRejectedValueOnce(new Error("db down"));
    expect((await resetPasswordAction("tok", "newpassw0rd")).success).toBe(true);
  });
});
