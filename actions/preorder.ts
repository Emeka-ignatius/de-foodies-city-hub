"use server";

import { guard, UserFacingError } from "../lib/action-result";
import { isComingSoonOn } from "../lib/coming-soon";
import { verifyPaystackPaymentAction } from "./orders";
import { assignFoundingNumber, createPreorder, getPreorderReceipt, saveEventLead, saveLead, saveMadeToOrderRequest } from "../lib/preorder-service";
import { clientIp, hit, LIMITS } from "../lib/rate-limit";
import type { EventLeadInput, LeadInput, MadeToOrderRequestInput, PreorderInput } from "../lib/schemas/preorder";

/**
 * Public actions behind the coming-soon page. The pre-order ones only work while the site is in coming-soon mode: once
 * we open, customers use the normal menu and checkout. Soup and catering requests are leads and always work.
 */
function requirePreordersOpen() {
  if (!isComingSoonOn()) throw new UserFacingError("Pre-orders have closed because we're open now. Please order from our menu.");
}

/** These forms are public: cap how fast one visitor can submit them (spam leads, fake pre-orders). */
async function throttle() {
  if (!hit(`public-form:ip:${await clientIp()}`, LIMITS.publicFormPerIp)) {
    throw new UserFacingError("You're sending these too quickly. Please wait a few minutes and try again.");
  }
}

/** Saves the name and WhatsApp number (and what's on the ticket) as soon as we have them. */
export async function saveLeadAction(input: LeadInput) {
  return guard(async () => {
    requirePreordersOpen();
    await throttle();
    return saveLead(input);
  });
}

/** Creates the unpaid order the customer is about to pay for. */
export async function createPreorderAction(input: PreorderInput) {
  return guard(async () => {
    requirePreordersOpen();
    await throttle();
    return createPreorder(input);
  });
}

export type PreorderReceipt = NonNullable<Awaited<ReturnType<typeof getPreorderReceipt>>>;

export type ConfirmPreorderResult =
  | { success: true; receipt: PreorderReceipt }
  | { success: false; code: string; message: string };

/** Confirms the payment with Paystack, then returns what the confirmation screen shows. */
export async function confirmPreorderPaymentAction(reference: string): Promise<ConfirmPreorderResult> {
  const verified = await verifyPaystackPaymentAction(reference);
  if (!verified.success) return { success: false, code: verified.code, message: verified.message };
  await assignFoundingNumber(verified.orderNumber); // normally already done; this makes it certain
  const receipt = await getPreorderReceipt(verified.orderNumber);
  if (!receipt) {
    return { success: false, code: "NOT_PREORDER", message: "We couldn't find that pre-order. Please message us on WhatsApp with your payment reference." };
  }
  return { success: true, receipt };
}

/**
 * Made-to-order request for a soup, stew or chicken dish (coming-soon page and /soups). Not a pre-order: nothing is
 * paid here, so it keeps working after launch.
 */
export async function saveMadeToOrderRequestAction(input: MadeToOrderRequestInput) {
  return guard(async () => {
    await throttle();
    await saveMadeToOrderRequest(input);
  });
}

/** Catering request (coming-soon page and /catering). Like made-to-order dishes, a lead rather than a pre-order, so never closed. */
export async function saveEventLeadAction(input: EventLeadInput) {
  return guard(async () => {
    await throttle();
    await saveEventLead(input);
  });
}
