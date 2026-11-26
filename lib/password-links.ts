import { createHash, randomBytes } from "crypto";
import { db } from "./db";

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Makes a one-time "set / reset your password" token for a user and returns the raw token (only its hash is stored).
 * Any older links for that user stop working.
 */
export async function createPasswordLink(userId: string, ttlMs: number): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await db.$transaction([
    db.passwordResetToken.deleteMany({ where: { userId } }),
    db.passwordResetToken.create({ data: { userId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMs) } }),
  ]);
  return token;
}
