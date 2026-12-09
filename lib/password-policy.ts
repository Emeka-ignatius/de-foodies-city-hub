import { createHash } from "crypto";
import { z } from "zod";

/**
 * One password rule for sign-up, reset and staff invites.
 * bcrypt only looks at the first 72 bytes, so anything longer would silently be truncated: refuse it instead.
 */
export const PasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters long.")
  .refine((p) => Buffer.byteLength(p, "utf8") <= 72, "Password is too long (72 characters max).")
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), "Use at least one letter and one number.");

export const BCRYPT_ROUNDS = 12;

/**
 * A short fingerprint of the stored password hash, kept in the session token. When the password changes
 * (reset link, admin action), the fingerprint no longer matches and every old session is signed out.
 */
export function passwordFingerprint(passwordHash: string | null | undefined): string {
  if (!passwordHash) return "none";
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}
