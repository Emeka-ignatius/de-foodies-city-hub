"use server";

import { createHash, randomBytes } from "crypto";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { db } from "../lib/db";
import { appUrl, sendPasswordResetEmail } from "../lib/mail";

const TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour
const RESEND_COOLDOWN_MS = 60 * 1000; // 1 request per minute per account

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const EmailSchema = z.string().email();
const PasswordSchema = z.string().min(6, "Password must be at least 6 characters long.");

/**
 * Always reports success so the response can't be used to discover which emails have accounts.
 */
export async function requestPasswordResetAction(email: string): Promise<{ success: true }> {
  const parsed = EmailSchema.safeParse(email.trim());
  if (!parsed.success) return { success: true };

  const user = await db.user.findUnique({ where: { email: parsed.data.toLowerCase() } });
  if (!user) return { success: true };

  const recent = await db.passwordResetToken.findFirst({
    where: { userId: user.id, createdAt: { gt: new Date(Date.now() - RESEND_COOLDOWN_MS) } },
  });
  if (recent) return { success: true };

  const token = randomBytes(32).toString("hex");
  await db.$transaction([
    // Only the newest link is ever valid.
    db.passwordResetToken.deleteMany({ where: { userId: user.id } }),
    db.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + TOKEN_TTL_MS),
      },
    }),
  ]);

  await sendPasswordResetEmail(user.email, `${appUrl()}/reset-password?token=${token}`);
  return { success: true };
}

export async function resetPasswordAction(
  token: string,
  newPassword: string
): Promise<{ success: boolean; error?: string }> {
  const pw = PasswordSchema.safeParse(newPassword);
  if (!pw.success) return { success: false, error: pw.error.issues[0].message };
  if (!token) return { success: false, error: "This reset link is invalid or has expired." };

  const record = await db.passwordResetToken.findUnique({ where: { tokenHash: hashToken(token) } });
  if (!record || record.usedAt || record.expiresAt < new Date()) {
    return { success: false, error: "This reset link is invalid or has expired." };
  }

  const hashed = await bcrypt.hash(pw.data, 10);
  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { password: hashed } }),
    // Burn every outstanding link for this user.
    db.passwordResetToken.deleteMany({ where: { userId: record.userId } }),
  ]);

  return { success: true };
}
