"use server";

import { z } from "zod";
import { Prisma, FulfillmentType, PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { db } from "../lib/db";
import { calculateOrderTotal } from "../lib/pricing";

export const CreateOrderSchema = z.object({
  branchId: z.string().min(1),
  fulfillmentType: z.nativeEnum(FulfillmentType),
  deliveryAddress: z.string().optional(),
  tableNumber: z.string().optional(),
  guestName: z.string().optional(),
  guestEmail: z.string().email().optional(),
  guestPhone: z.string().optional(),
  userId: z.string().optional(),
  items: z.array(
    z.object({
      menuItemId: z.string().min(1),
      quantity: z.number().int().min(1),
      selectedModifiers: z.array(
        z.object({
          name: z.string(),
          priceDelta: z.string(),
        })
      ),
    })
  ).min(1),
});

export type CreateOrderInput = z.infer<typeof CreateOrderSchema>;

export async function createInstantOrderAction(input: CreateOrderInput) {
  const validated = CreateOrderSchema.parse(input);

  return await db.$transaction(async (tx: any) => {
    // 1. Fetch branch to verify it is active
    const branch = await tx.branch.findUnique({
      where: { id: validated.branchId },
    });
    if (!branch || !branch.isActive) {
      throw new Error("Branch is inactive or does not exist");
    }

    // 2. Fetch live items & branch menu items to verify availability and authoritative pricing
    const menuItemIds = validated.items.map((i) => i.menuItemId);
    const menuItems = await tx.menuItem.findMany({
      where: { id: { in: menuItemIds } },
    });

    const branchMenuItems = await tx.branchMenuItem.findMany({
      where: {
        branchId: validated.branchId,
        menuItemId: { in: menuItemIds },
      },
    });

    const pricingInput = validated.items.map((cartItem) => {
      const liveItem = menuItems.find((m: any) => m.id === cartItem.menuItemId);
      if (!liveItem || !liveItem.isAvailable) {
        throw new Error(`Menu item ${cartItem.menuItemId} is unavailable`);
      }

      const branchItem = branchMenuItems.find((b: any) => b.menuItemId === cartItem.menuItemId);
      if (branchItem && !branchItem.isAvailableAtBranch) {
        throw new Error(`Menu item ${cartItem.menuItemId} is unavailable at this location`);
      }

      const authoritativeBasePrice = branchItem?.branchPriceOverride
        ? branchItem.branchPriceOverride.toString()
        : liveItem.basePrice.toString();

      return {
        basePrice: authoritativeBasePrice,
        quantity: cartItem.quantity,
        selectedModifiers: cartItem.selectedModifiers,
      };
    });

    // 3. Calculate authoritative server-side total
    const totalAmount = calculateOrderTotal(pricingInput);
    const orderNumber = `DF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // 4. Create InstantOrder with initial status AWAITING_PAYMENT and PENDING paymentStatus
    const order = await tx.instantOrder.create({
      data: {
        orderNumber,
        branchId: validated.branchId,
        userId: validated.userId,
        fulfillmentType: validated.fulfillmentType,
        deliveryAddress: validated.deliveryAddress,
        tableNumber: validated.tableNumber,
        guestName: validated.guestName,
        guestEmail: validated.guestEmail,
        guestPhone: validated.guestPhone,
        paymentStatus: PaymentStatus.PENDING,
        status: FulfillmentStatus.AWAITING_PAYMENT,
        totalAmount,
      },
    });

    // 5. Create immutable snapshots for each line item
    for (let i = 0; i < validated.items.length; i++) {
      const cartItem = validated.items[i];
      const liveItem = menuItems.find((m: any) => m.id === cartItem.menuItemId)!;
      const branchItem = branchMenuItems.find((b: any) => b.menuItemId === cartItem.menuItemId);

      const basePriceStr = branchItem?.branchPriceOverride
        ? branchItem.branchPriceOverride.toString()
        : liveItem.basePrice.toString();

      let unitPrice = new Prisma.Decimal(basePriceStr);
      for (const mod of cartItem.selectedModifiers) {
        unitPrice = unitPrice.add(new Prisma.Decimal(mod.priceDelta));
      }

      await tx.instantOrderItem.create({
        data: {
          orderId: order.id,
          menuItemId: liveItem.id,
          itemNameSnapshot: liveItem.title,
          unitPriceSnapshot: unitPrice,
          modifiersSnapshotJson: JSON.stringify(cartItem.selectedModifiers),
          quantity: cartItem.quantity,
        },
      });
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalAmount,
      status: order.status,
      paymentStatus: order.paymentStatus,
    };
  });
}
