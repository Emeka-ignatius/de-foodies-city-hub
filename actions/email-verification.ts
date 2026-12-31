"use server";

import { auth } from "../auth";
import { db } from "../lib/db";
import { guard, UserFacingError } from "../lib/action-result";
import { clientIp, hit, LIMITS } from "../lib/rate-limit";
import { sendVerificationCode, verifyCode } from "../lib/email-verification";

async function signedInUserId(): Promise<string> {
  const id = (await auth())?.user?.id;
  if (!id) throw new UserFacingError("Please sign in first.");
  return id;
}

/**
 * Checks the 6-digit code emailed to the signed-in person. On success their email is confirmed and earlier guest orders
 * on that email are attached. A wrong code never says whether any earlier orders exist.
 */
export async function verifyEmailCodeAction(code: string) {
  return guard<{ linked: number }>(async () => {
    const userId = await signedInUserId();
    if (!hit(`verify-code:user:${userId}`, LIMITS.verifyCodePerUser) || !hit(`verify-code:ip:${await clientIp()}`, LIMITS.verifyCodePerIp)) {
      throw new UserFacingError("Too many attempts. Please wait a few minutes and try again.");
    }
    const r = await verifyCode(userId, typeof code === "string" ? code.slice(0, 20) : "");
    if (!r.ok) throw new UserFacingError("That code isn't right or has expired. Check the email, or ask for a new code.");
    return { linked: r.linked };
  });
}

/** Sends a new code to the signed-in person. Always answers the same way, whether or not one was actually sent. */
export async function resendVerificationCodeAction() {
  return guard<{ message: string }>(async () => {
    const userId = await signedInUserId();
    const message = "If your email address is valid, a new code is on its way.";
    if (!hit(`resend-code:user:${userId}`, LIMITS.resendCodePerUser) || !hit(`resend-code:ip:${await clientIp()}`, LIMITS.resendCodePerIp)) {
      return { message };
    }
    const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, emailVerifiedAt: true } });
    if (user && !user.emailVerifiedAt) {
      try {
        await sendVerificationCode({ id: user.id, email: user.email });
      } catch (err) {
        console.error("[resendVerificationCodeAction] failed:", err);
      }
    }
    return { message };
  });
}
