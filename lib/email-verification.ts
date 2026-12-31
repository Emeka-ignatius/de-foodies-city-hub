import { createHash, randomInt, timingSafeEqual } from "crypto";
import { db } from "./db";
import { sendEmail } from "./mail";
import { isRealCustomerEmail } from "./order-emails";
import { linkGuestOrders } from "./guest-account";

/**
 * Proves a person owns the email on their account, with a 6-digit code we email them.
 *
 * Why: guest orders are matched to an account by email. Sign-up does not check the email is yours, so without this
 * anyone could sign up with a stranger's address and read that stranger's guest orders (name, address). Earlier guest
 * orders are therefore linked only after the code is entered (or a password reset link, which proves the same thing).
 *
 * Only a SHA-256 of `userId:code` is stored, never the code. A code lasts 10 minutes, burns after 5 wrong tries, and a
 * new one can be requested once a minute.
 */

export const CODE_TTL_MS = 10 * 60 * 1000;
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_ATTEMPTS = 5;

export const hashCode = (userId: string, code: string) => createHash("sha256").update(`${userId}:${code}`).digest("hex");

const safeEqualHex = (a: string, b: string) => {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
};

export type SendResult = { sent: boolean; reason?: "not-real-email" | "cooldown" | "mail-failed" };

/** Emails a fresh code, replacing any earlier one. Never throws on mail trouble; the result says whether it went out. */
export async function sendVerificationCode(user: { id: string; email: string }, now = new Date()): Promise<SendResult> {
  if (!isRealCustomerEmail(user.email)) return { sent: false, reason: "not-real-email" };

  const latest = await db.emailVerification.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
  if (latest && now.getTime() - latest.createdAt.getTime() < RESEND_COOLDOWN_MS) return { sent: false, reason: "cooldown" };

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await db.emailVerification.deleteMany({ where: { userId: user.id } });
  await db.emailVerification.create({
    data: { userId: user.id, codeHash: hashCode(user.id, code), expiresAt: new Date(now.getTime() + CODE_TTL_MS) },
  });

  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`;
  const ok = await sendEmail(
    user.email,
    `${code} is your De-Foodies confirmation code`,
    `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#121212">
      <h2 style="margin:0 0 12px">Confirm your email</h2>
      <p>Enter this code on De-Foodies City Hub to confirm your email and see your earlier orders in your account.</p>
      <p style="margin:24px 0"><span style="display:inline-block;background:#F29F05;color:#121212;padding:12px 24px;border-radius:12px;font-weight:700;font-size:28px;letter-spacing:6px">${code}</span></p>
      <p style="color:#7A767B;font-size:13px">This code expires in 10 minutes. If you didn't create an account or place an order with us, you can safely ignore this email.</p>
    </div>`,
    `Your De-Foodies confirmation code is ${spaced}. It expires in 10 minutes. If you didn't ask for it, ignore this email.`,
    { tag: "email_code" }
  );
  if (!ok && process.env.NODE_ENV !== "production") console.info(`[mail] DEV confirmation code for ${user.email}: ${code}`);
  return ok ? { sent: true } : { sent: false, reason: "mail-failed" };
}

export type VerifyResult = { ok: true; linked: number } | { ok: false };

/** Checks a code. On success: marks the email confirmed, burns codes, and links the earlier guest orders. */
export async function verifyCode(userId: string, rawCode: string, now = new Date()): Promise<VerifyResult> {
  const code = typeof rawCode === "string" ? rawCode.replace(/\s+/g, "") : "";
  if (!/^\d{6}$/.test(code)) return { ok: false };

  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, emailVerifiedAt: true } });
  if (!user) return { ok: false };

  const record = await db.emailVerification.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
  if (!record) return { ok: false };
  if (record.expiresAt.getTime() <= now.getTime() || record.attempts >= MAX_ATTEMPTS) {
    await db.emailVerification.deleteMany({ where: { userId } });
    return { ok: false };
  }

  // Count the try BEFORE comparing, atomically, so parallel guesses can't get more than MAX_ATTEMPTS looks.
  const { attempts } = await db.emailVerification.update({ where: { id: record.id }, data: { attempts: { increment: 1 } }, select: { attempts: true } });
  if (attempts > MAX_ATTEMPTS) {
    await db.emailVerification.deleteMany({ where: { userId } });
    return { ok: false };
  }
  if (!safeEqualHex(record.codeHash, hashCode(userId, code))) {
    if (attempts >= MAX_ATTEMPTS) await db.emailVerification.deleteMany({ where: { userId } });
    return { ok: false };
  }

  if (!user.emailVerifiedAt) await db.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } });
  await db.emailVerification.deleteMany({ where: { userId } });
  let linked = 0;
  try {
    linked = (await linkGuestOrders({ id: user.id, email: user.email })).linked;
  } catch (err) {
    console.error("[verifyCode] linking guest orders failed:", err);
  }
  return { ok: true, linked };
}
