"use server";

import { createOrderOrThrow } from "../lib/create-order";
import { markOrderPaid } from "../lib/order-service";
import type { CreateOrderInput } from "../lib/schemas/orders";
import { OrderRuleError, type OrderFailure, type PaymentFailure } from "../lib/order-errors";
import { paidTowardOrderKobo } from "../lib/paystack-amount";
import { clientIp, hit, LIMITS } from "../lib/rate-limit";
import { guard, UserFacingError } from "../lib/action-result";
import { previewPromo } from "../lib/promo-service";
import { normalizePhone } from "../lib/whatsapp";

export type CreateOrderResult =
  | ({ ok: true } & Awaited<ReturnType<typeof createOrderOrThrow>>)
  | OrderFailure;

/**
 * Creates the order, or tells the customer exactly why not. Rule failures (sold out, branch closed…) come back
 * as `{ ok: false, code, message, menuItemIds }` because a thrown message would be hidden in production.
 */
export async function createInstantOrderAction(input: CreateOrderInput): Promise<CreateOrderResult> {
  if (!hit(`order-create:ip:${await clientIp()}`, LIMITS.orderCreatePerIp)) {
    return { ok: false, code: "RATE_LIMITED", message: "Too many orders from this connection. Please wait a few minutes.", menuItemIds: [] };
  }
  try {
    return { ok: true, ...(await createOrderOrThrow(input)) };
  } catch (err) {
    if (err instanceof OrderRuleError) {
      return { ok: false, code: err.code, message: err.message, menuItemIds: err.menuItemIds };
    }
    if (err instanceof Error && err.name === "ZodError") {
      return {
        ok: false,
        code: "INVALID_ORDER",
        message: "Some of your order details are missing or invalid. Please check them and try again.",
        menuItemIds: [],
      };
    }
    throw err; // a real bug: logged by Next, and the customer gets a generic "something went wrong"
  }
}

/**
 * "Apply" on a promo code: says whether it works for this customer and what it takes off. Only a preview: the order
 * checks the code again and works out the discount itself.
 */
export async function checkPromoAction(input: { code: string; email?: string; phone?: string }) {
  return guard(async () => {
    if (!hit(`promo-check:ip:${await clientIp()}`, LIMITS.promoCheckPerIp)) throw new UserFacingError("Too many tries. Please wait a few minutes.");
    const text = (v: unknown, max: number) => (typeof v === "string" && v.length <= max ? v.trim() : "");
    let account: { id?: string; email?: string | null } | undefined;
    try {
      const { auth } = await import("../auth");
      account = (await auth())?.user;
    } catch {
      account = undefined;
    }
    try {
      return await previewPromo(text(input?.code, 40), {
        userId: account?.id,
        email: account?.email ?? text(input?.email, 254),
        phone: normalizePhone(text(input?.phone, 25)),
      });
    } catch (err) {
      if (err instanceof OrderRuleError) throw new UserFacingError(err.message);
      throw err;
    }
  });
}

export type VerifyPaymentResult =
  | { success: true; reference: string; orderNumber: string; updatedCount: number }
  | PaymentFailure;

/**
 * Confirms a payment with Paystack. Expected outcomes come back as a result (not a thrown error) so the
 * customer sees the real situation, which matters most here: they may already have been charged.
 */
export async function verifyPaystackPaymentAction(reference: string): Promise<VerifyPaymentResult> {
  // Paystack references are short and plain; refuse anything else before it reaches Paystack's URL.
  if (typeof reference !== "string" || !/^[A-Za-z0-9._=-]{1,100}$/.test(reference)) {
    return { success: false, code: "NOT_CONFIRMED", message: "That payment reference isn't valid." };
  }
  if (!hit(`pay-verify:ip:${await clientIp()}`, LIMITS.paymentVerifyPerIp)) {
    return { success: false, code: "UNAVAILABLE", message: "We couldn't confirm your payment right now. Please wait a minute and try again." };
  }
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    console.error("[verifyPaystackPaymentAction] PAYSTACK_SECRET_KEY is not configured");
    return {
      success: false,
      code: "UNAVAILABLE",
      message: "We couldn't confirm your payment right now.",
    };
  }

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);

  if (!res || !res.ok) {
    // Can't reach Paystack, so we simply don't know. Never imply the payment failed.
    return { success: false, code: "UNAVAILABLE", message: "We couldn't confirm your payment right now." };
  }

  const payload = await res.json().catch(() => null);
  if (!payload?.status || payload.data?.status !== "success") {
    return {
      success: false,
      code: "NOT_CONFIRMED",
      message: payload.message || "Paystack did not report this payment as successful.",
    };
  }

  const transactionRef: string = payload.data?.reference || reference;
  // The checkout sets ref === orderNumber, so it is the fallback when metadata is absent.
  const orderNumber: string = payload.data?.metadata?.orderNumber || transactionRef;

  try {
    // Shared with the webhook: idempotent, validates the paid amount, audits + broadcasts.
    const { processed } = await markOrderPaid({
      orderNumber,
      reference: transactionRef,
      paidKobo: paidTowardOrderKobo(payload.data),
    });
    return { success: true, reference: transactionRef, orderNumber, updatedCount: processed };
  } catch (err) {
    if (err instanceof Error && err.message.includes("Paid amount does not match")) {
      return {
        success: false,
        code: "AMOUNT_MISMATCH",
        message: "The amount paid doesn't match your order total.",
      };
    }
    throw err;
  }
}
