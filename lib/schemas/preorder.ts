import { z } from "zod";
import { OrderItemSchema, VisitSchema } from "./orders";

const name = z.string().trim().min(2, "Please tell us your name").max(80);
const whatsapp = z.string().trim().min(7, "Please enter your WhatsApp number").max(25);

/** Step 2 of the ticket: a name and a WhatsApp number. Saved before payment so an abandoned ticket is still a lead. */
export const LeadInputSchema = z.object({
  name,
  whatsapp,
  items: z.array(OrderItemSchema).max(40),
});

/** The full pre-order, ready to pay for. */
export const PreorderInputSchema = z.object({
  name,
  whatsapp,
  address: z.string().trim().min(5, "Please add your delivery address").max(300),
  area: z.string().trim().max(80).optional(),
  /** Signed map point from the address search; prices the delivery with Chowdeck */
  deliveryLocation: z.string().max(2000).optional(),
  /** Who the customer picked to deliver: Chowdeck or our own rider */
  deliveryCourier: z.enum(["chowdeck", "own"]).optional(),
  /** Optional: only used for Paystack's receipt. When empty we generate one behind the scenes. */
  email: z.union([z.literal(""), z.string().trim().email("That email doesn't look right")]).optional(),
  /** Promo or referral code. Checked and priced again on the server. */
  promoCode: z.string().trim().max(40).optional(),
  /** Where the customer came from: for the marketing report only, cleaned by lib/attribution.ts */
  visit: VisitSchema,
  items: z.array(OrderItemSchema).min(1, "Add something to your ticket first").max(40),
});

export const EventLeadSchema = z.object({
  name,
  whatsapp,
  note: z.string().trim().max(500).optional(),
});

/** A made-to-order dish (soup, stew, chicken…). Priced later from a market list, so there is no amount here. */
export const MadeToOrderRequestSchema = z.object({
  name,
  whatsapp,
  dish: z.string().trim().min(2, "Tell us which dish you want").max(60),
  where: z.enum(["home", "delivery"], { message: "Tell us where you'd like it cooked" }),
  people: z.string().trim().max(40).optional(),
  area: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
});

export type MadeToOrderRequestInput = z.infer<typeof MadeToOrderRequestSchema>;
export type LeadInput = z.infer<typeof LeadInputSchema>;
export type PreorderInput = z.infer<typeof PreorderInputSchema>;
export type EventLeadInput = z.infer<typeof EventLeadSchema>;
