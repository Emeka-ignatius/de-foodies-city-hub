import bcrypt from "bcryptjs";
import { PaymentStatus, Role } from "@prisma/client";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { BCRYPT_ROUNDS } from "./password-policy";
import { verifyGuestTrackingToken } from "./guest-access";
import { isRealCustomerEmail } from "./order-emails";

/**
 * Attaches a person's earlier guest orders to their account.
 *
 * Call this ONLY once the person has proven they own the email (6-digit code or password reset).
 *
 * Matched on EMAIL only, case-insensitively. A phone number is deliberately not used: nothing proves who owns it, so
 * anyone could sign up with a stranger's number and read that stranger's name and delivery address.
 *
 * Marketing consent is carried over only if it was given on one of those orders. It is never invented.
 */
export async function linkGuestOrders(user: { id: string; email: string }): Promise<{ linked: number; consent: boolean }> {
  const email = user.email.trim().toLowerCase();
  if (!isRealCustomerEmail(email)) return { linked: 0, consent: false };

  const mine = { userId: null, guestEmail: { equals: email, mode: "insensitive" as const } };
  const consented = await db.instantOrder.count({ where: { ...mine, marketingConsent: true } });
  const { count } = await db.instantOrder.updateMany({ where: mine, data: { userId: user.id } });

  if (consented > 0) {
    await db.user.updateMany({
      where: { id: user.id, marketingConsent: false },
      data: { marketingConsent: true, marketingConsentAt: new Date() },
    });
  }
  return { linked: count, consent: consented > 0 };
}

/**
 * "Save my details for next time": turns a guest order into an account, with the details the customer already gave.
 * Only someone holding that order's signed link (the browser that just paid) can do this, and only for a paid order.
 * Never required to order: this runs after the money is taken.
 *
 * Only that one order is linked here. The email is NOT marked verified, so the caller should send a confirmation code
 * (sendVerificationCode) before any other guest orders on this email are attached.
 */
export async function createAccountFromGuestOrder(input: { orderNumber: string; token: string; passwordHash: string }) {
  if (!verifyGuestTrackingToken(input.orderNumber, input.token)) {
    throw new UserFacingError("We couldn't confirm this order. Please create an account from the sign-up page instead.");
  }
  const order = await db.instantOrder.findUnique({
    where: { orderNumber: input.orderNumber },
    select: { userId: true, paymentStatus: true, guestName: true, guestEmail: true, guestPhone: true, marketingConsent: true },
  });
  if (!order || order.userId || order.paymentStatus !== PaymentStatus.PAID || !isRealCustomerEmail(order.guestEmail)) {
    throw new UserFacingError("We couldn't save your details from this order. Please create an account from the sign-up page instead.");
  }

  const email = order.guestEmail.toLowerCase();
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new UserFacingError("There's already an account with this email. Sign in and your orders will be there.");
  }

  const user = await db.user.create({
    data: {
      email,
      name: order.guestName?.trim() || null,
      phone: order.guestPhone ?? null,
      password: input.passwordHash,
      // Public sign-up is always CUSTOMER; staff roles are granted by admins/seed only.
      role: Role.CUSTOMER,
      marketingConsent: order.marketingConsent,
      marketingConsentAt: order.marketingConsent ? new Date() : null,
    },
  });
  // The order whose signed link they hold is theirs for certain: link just that one. Older guest orders on the same
  // email wait until they confirm the email with the code (sign-up doesn't prove who owns an address).
  await db.instantOrder.updateMany({ where: { orderNumber: input.orderNumber, userId: null }, data: { userId: user.id } });
  return user;
}

export const hashPassword = (password: string) => bcrypt.hash(password, BCRYPT_ROUNDS);
