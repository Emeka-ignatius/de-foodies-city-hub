"use server";

import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "../lib/db";
import { createPasswordLink, hashToken } from "../lib/password-links";
import { appUrl, sendPasswordResetEmail } from "../lib/mail";
import { BCRYPT_ROUNDS, PasswordSchema } from "../lib/password-policy";
import { clientIp, hit, LIMITS } from "../lib/rate-limit";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const RESEND_COOLDOWN_MS = 60 * 1000; // 1 request per minute per account

const EmailSchema = z.string().max(254).email();

/**
 * Always reports success so the response can't be used to discover which emails have accounts.
 */
export async function requestPasswordResetAction(email: string): Promise<{ success: true }> {
  // Silently drop floods (mail-bombing someone's inbox, burning our Resend quota). Still "success" so it leaks nothing.
  if (!hit(`pwreset:ip:${await clientIp()}`, LIMITS.passwordResetPerIp)) return { success: true };
  if (typeof email !== "string") return { success: true };
  const parsed = EmailSchema.safeParse(email.trim());
  if (!parsed.success) return { success: true };

  const user = await db.user.findUnique({ where: { email: parsed.data.toLowerCase() } });
  if (!user) return { success: true };

  const recent = await db.passwordResetToken.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
  });
  if (recent) return { success: true };

  const token = await createPasswordLink(user.id, TOKEN_TTL_MS);

  await sendPasswordResetEmail(user.email, `${appUrl()}/reset-password?token=${token}`);
  return { success: true };
}

export async function resetPasswordAction(
  token: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const pw = PasswordSchema.safeParse(newPassword);
  if (!pw.success) return { success: false, error: pw.error.issues[0].message };
  if (!token || typeof token !== "string" || token.length > 200) {
    return { success: false, error: "This reset link is invalid or has expired." };
  }

  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    return { success: false, error: "This reset link is invalid or has expired." };
  }

  // Changing the hash also signs out every existing session for this account (see passwordFingerprint in auth.ts).
  const hashed = await bcrypt.hash(pw.data, BCRYPT_ROUNDS);
  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { password: hashed } }),
    // Burn every outstanding link for this user.
    db.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
  ]);

  return { success: true };
}
