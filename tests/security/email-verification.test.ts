import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "crypto";

const { db, sendEmail, linkGuestOrders } = vi.hoisted(() => ({
  db: {
    user: { findUnique: vi.fn(), update: vi.fn() },
    emailVerification: { findFirst: vi.fn(), create: vi.fn(), deleteMany: vi.fn(), update: vi.fn() },
  },
  sendEmail: vi.fn(),
  linkGuestOrders: vi.fn(),
}));
vi.mock("../../lib/db", () => ({ db }));
vi.mock("../../lib/mail", () => ({ sendEmail }));
vi.mock("../../lib/guest-account", () => ({ linkGuestOrders }));

import { sendVerificationCode, verifyCode, hashCode, MAX_ATTEMPTS } from "../../lib/email-verification";

const user = { id: "u1", email: "ada@example.com" };
const NOW = new Date("2026-12-30T10:00:00Z");

/** Sends a code and returns the 6 digits the email carried. */
async function issue() {
  db.emailVerification.findFirst.mockResolvedValueOnce(null);
  sendEmail.mockResolvedValueOnce(true);
  await sendVerificationCode(user, NOW);
  return (sendEmail.mock.calls.at(-1)![3] as string).match(/is (\d{3}) (\d{3})/)!.slice(1).join("");
}

beforeEach(() => {
  vi.clearAllMocks();
  linkGuestOrders.mockResolvedValue({ linked: 2, consent: false });
});

describe("sendVerificationCode", () => {
  it("stores only a SHA-256 of userId:code, expires in 10 minutes and replaces older codes", async () => {
    const code = await issue();
    expect(code).toMatch(/^\d{6}$/);
    const data = db.emailVerification.create.mock.calls[0][0].data;
    expect(data.codeHash).toBe(createHash("sha256").update(`u1:${code}`).digest("hex"));
    expect(JSON.stringify(db.emailVerification.create.mock.calls[0])).not.toContain(`"${code}"`);
    expect(data.expiresAt.getTime() - NOW.getTime()).toBe(10 * 60 * 1000);
    expect(db.emailVerification.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(sendEmail.mock.calls[0][0]).toBe("ada@example.com");
  });

  it("won't send another within 60 seconds", async () => {
    db.emailVerification.findFirst.mockResolvedValueOnce({ createdAt: new Date(NOW.getTime() - 30_000) });
    expect(await sendVerificationCode(user, NOW)).toEqual({ sent: false, reason: "cooldown" });
    expect(sendEmail).not.toHaveBeenCalled();
    expect(db.emailVerification.create).not.toHaveBeenCalled();
  });

  it("sends again once the cooldown has passed", async () => {
    db.emailVerification.findFirst.mockResolvedValueOnce({ createdAt: new Date(NOW.getTime() - 61_000) });
    sendEmail.mockResolvedValueOnce(true);
    expect(await sendVerificationCode(user, NOW)).toEqual({ sent: true });
  });

  it("skips made-up pre-order addresses", async () => {
    const r = await sendVerificationCode({ id: "u2", email: "2348031234567@preorder.defoodiescityhub.com" }, NOW);
    expect(r.sent).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

describe("verifyCode", () => {
  const record = (code: string, over: Record<string, unknown> = {}) => ({
    id: "v1", userId: "u1", codeHash: hashCode("u1", code), attempts: 0, expiresAt: new Date(NOW.getTime() + 60_000), createdAt: NOW, ...over,
  });
  beforeEach(() => {
    db.user.findUnique.mockResolvedValue({ id: "u1", email: "ada@example.com", emailVerifiedAt: null });
    db.emailVerification.update.mockImplementation(async () => ({ attempts: 1 }));
  });

  it("right code: confirms the email, burns codes and links earlier orders", async () => {
    db.emailVerification.findFirst.mockResolvedValue(record("123456"));
    expect(await verifyCode("u1", "123 456", NOW)).toEqual({ ok: true, linked: 2 });
    expect(db.user.update).toHaveBeenCalledWith({ where: { id: "u1" }, data: { emailVerifiedAt: NOW } });
    expect(db.emailVerification.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
    expect(linkGuestOrders).toHaveBeenCalledWith({ id: "u1", email: "ada@example.com" });
  });

  it("wrong code: nothing is confirmed or linked", async () => {
    db.emailVerification.findFirst.mockResolvedValue(record("123456"));
    expect(await verifyCode("u1", "654321", NOW)).toEqual({ ok: false });
    expect(db.user.update).not.toHaveBeenCalled();
    expect(linkGuestOrders).not.toHaveBeenCalled();
  });

  it("malformed input never reaches the database", async () => {
    expect(await verifyCode("u1", "12ab56", NOW)).toEqual({ ok: false });
    expect(await verifyCode("u1", "", NOW)).toEqual({ ok: false });
    expect(db.emailVerification.findFirst).not.toHaveBeenCalled();
  });

  it("an expired code fails even if right, and is deleted", async () => {
    db.emailVerification.findFirst.mockResolvedValue(record("123456", { expiresAt: new Date(NOW.getTime() - 1) }));
    expect(await verifyCode("u1", "123456", NOW)).toEqual({ ok: false });
    expect(db.emailVerification.deleteMany).toHaveBeenCalled();
    expect(linkGuestOrders).not.toHaveBeenCalled();
  });

  it("burns the code on the 5th wrong try", async () => {
    db.emailVerification.findFirst.mockResolvedValue(record("123456", { attempts: MAX_ATTEMPTS - 1 }));
    db.emailVerification.update.mockResolvedValue({ attempts: MAX_ATTEMPTS });
    expect(await verifyCode("u1", "000000", NOW)).toEqual({ ok: false });
    expect(db.emailVerification.deleteMany).toHaveBeenCalledWith({ where: { userId: "u1" } });
  });

  it("a code already at the attempt limit is refused even when right", async () => {
    db.emailVerification.findFirst.mockResolvedValue(record("123456", { attempts: MAX_ATTEMPTS }));
    expect(await verifyCode("u1", "123456", NOW)).toEqual({ ok: false });
    expect(linkGuestOrders).not.toHaveBeenCalled();
  });

  it("parallel guesses past the limit are refused even with the right code", async () => {
    db.emailVerification.findFirst.mockResolvedValue(record("123456", { attempts: 3 }));
    db.emailVerification.update.mockResolvedValue({ attempts: MAX_ATTEMPTS + 1 });
    expect(await verifyCode("u1", "123456", NOW)).toEqual({ ok: false });
    expect(linkGuestOrders).not.toHaveBeenCalled();
  });

  it("no code on file: fails", async () => {
    db.emailVerification.findFirst.mockResolvedValue(null);
    expect(await verifyCode("u1", "123456", NOW)).toEqual({ ok: false });
  });

  it("round trip: the emailed code verifies", async () => {
    const code = await issue();
    db.emailVerification.findFirst.mockResolvedValue({ ...db.emailVerification.create.mock.calls[0][0].data, id: "v1", attempts: 0, createdAt: NOW });
    expect(await verifyCode("u1", code, NOW)).toEqual({ ok: true, linked: 2 });
  });
});
