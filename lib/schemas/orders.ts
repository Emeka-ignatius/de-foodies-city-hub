import { z } from "zod";
import { FulfillmentType } from "@prisma/client";

export const OrderItemSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  selectedModifiers: z.array(
    z.object({
      name: z.string(),
      priceDelta: z.string(),
    })
  ),
});

/** Odd values are cleaned or dropped, never refused: a strange link must not stop someone ordering. */
export const VisitSchema = z
  .object({
    source: z.string().max(500).optional(),
    medium: z.string().max(500).optional(),
    campaign: z.string().max(500).optional(),
    landing: z.string().max(500).optional(),
    /** The footprints visit (lib/footprints.ts). Kept only if it looks like one of our random ids. */
    visitId: z.string().max(500).optional(),
  })
  .optional()
  .catch(undefined);

export const CreateOrderSchema = z.object({
  branchId: z.string().min(1),
  fulfillmentType: z.nativeEnum(FulfillmentType),
  deliveryAddress: z.string().optional(),
  /** Delivery: the signed map point from the address search (lib/delivery-pricing.ts). Prices the delivery. */
  deliveryLocation: z.string().max(2000).optional(),
  /** Delivery: who the customer picked to deliver. Re-priced on the server; never trusted for the fee. */
  deliveryCourier: z.enum(["chowdeck", "own"]).optional(),
  /**
   * "later": the customer agreed to have it cooked when the kitchen opens (a closed branch for pickup, or the nearer
   * branch that's closed today for delivery). Anything else means cook now.
   */
  when: z.enum(["now", "later"]).optional(),
  /** Dine-in: the DiningTable the customer picked (the label is read from the table, never from the client) */
  tableId: z.string().optional(),
  /** Who is ordering. Required when nobody is signed in (checked in createOrderOrThrow, with friendly wording). */
  guestName: z.string().trim().max(80).optional(),
  guestEmail: z.string().trim().max(254).email().optional(),
  guestPhone: z.string().trim().max(25).optional(),
  /** "Send me deals by WhatsApp or email": only ever true when the customer ticked it */
  marketingConsent: z.boolean().optional(),
  /** Promo or referral code. Checked and priced again on the server. */
  promoCode: z.string().trim().max(40).optional(),
  /** Where the customer came from: for the marketing report only, cleaned by lib/attribution.ts */
  visit: VisitSchema,
  userId: z.string().optional(),
  items: z.array(OrderItemSchema).min(1),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
