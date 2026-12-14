"use server";

import { z } from "zod";
import { signIn } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { PasswordSchema } from "../lib/password-policy";
import { clientIp, hit, LIMITS } from "../lib/rate-limit";
import { createAccountFromGuestOrder, hashPassword } from "../lib/guest-account";

// .strict(): nothing but these three fields is accepted, so nothing like a role can ride along.
const SaveDetailsSchema = z
  .object({
    orderNumber: z.string().min(1).max(60),
    token: z.string().length(32),
    password: PasswordSchema,
  })
  .strict();

/**
 * "Save my details for next time", offered after a guest's payment goes through.
 * Makes an account from the details already given on the order (the customer only chooses a password), links their
 * earlier guest orders, and signs them in. The order itself never depends on this.
 */
export async function saveGuestDetailsAction(input: z.infer<typeof SaveDetailsSchema>) {
  return guard<{ email: string }>(async () => {
    if (!hit(`guest-account:ip:${await clientIp()}`, LIMITS.guestAccountPerIp)) {
      throw new UserFacingError("Too many attempts. Please try again later.");
    }
    const parsed = SaveDetailsSchema.safeParse(input);
    if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message || "Please check your password and try again.");
    const { orderNumber, token, password } = parsed.data;

    const user = await createAccountFromGuestOrder({ orderNumber, token, passwordHash: await hashPassword(password) });
    try {
      await signIn("credentials", { email: user.email, password, redirect: false });
    } catch {
      // The account exists; they can sign in from the login page. Don't make a saved account look like a failure.
    }
    try {
      const { emailWelcome } = await import("../lib/order-emails");
      await emailWelcome({ id: user.id, email: user.email, name: user.name });
    } catch (err) {
      console.error("[saveGuestDetailsAction] welcome email failed:", err);
    }
    return { email: user.email };
  });
}
