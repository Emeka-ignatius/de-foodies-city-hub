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

export const CreateOrderSchema = z.object({
  branchId: z.string().min(1),
  fulfillmentType: z.nativeEnum(FulfillmentType),
  deliveryAddress: z.string().optional(),
  /** Dine-in: the DiningTable the customer picked (the label is read from the table, never from the client) */
  tableId: z.string().optional(),
  guestName: z.string().optional(),
  guestEmail: z.string().email().optional(),
  guestPhone: z.string().optional(),
  userId: z.string().optional(),
  items: z.array(OrderItemSchema).min(1),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;
