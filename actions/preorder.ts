"use server";

import { guard, UserFacingError } from "../lib/action-result";
import { isComingSoonOn } from "../lib/coming-soon";
import { verifyPaystackPaymentAction } from "./orders";
import { assignFoundingNumber, createPreorder, getPreorderReceipt, saveEventLead, saveLead, saveSoupRequest } from "../lib/preorder-service";
import type { EventLeadInput, LeadInput, PreorderInput, SoupRequestInput } from "../lib/schemas/preorder";

/**
 * Public actions behind the coming-soon page. They only work while the site is in coming-soon mode: once we open,
 * customers use the normal menu and checkout, and these stop accepting new pre-orders.
 */
function requirePreordersOpen() {
  if (!isComingSoonOn()) throw new UserFacingError("Pre-orders have closed because we're open now. Please order from our menu.");
}

/** Saves the name and WhatsApp number (and what's on the ticket) as soon as we have them. */
export async function saveLeadAction(input: LeadInput) {
  return guard(async () => {
    requirePreordersOpen();
    return saveLead(input);
  });
}

/** Creates the unpaid order the customer is about to pay for. */
export async function createPreorderAction(input: PreorderInput) {
  return guard(async () => {
    requirePreordersOpen();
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

/** Made-to-order soup box. */
export async function saveSoupRequestAction(input: SoupRequestInput) {
  return guard(async () => {
    requirePreordersOpen();
    await saveSoupRequest(input);
  });
}

/** "Planning a wedding or an office lunch?" box. */
export async function saveEventLeadAction(input: EventLeadInput) {
  return guard(async () => {
    requirePreordersOpen();
    await saveEventLead(input);
  });
}
