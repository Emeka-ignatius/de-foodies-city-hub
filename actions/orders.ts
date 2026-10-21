"use server";

import { Prisma, PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { db } from "../lib/db";
import { calculateOrderTotal, computePayable } from "../lib/pricing";
import { markOrderPaid } from "../lib/order-service";
import { CreateOrderSchema, CreateOrderInput } from "../lib/schemas/orders";

export async function createInstantOrderAction(input: CreateOrderInput) {

  const validated = CreateOrderSchema.parse(input);

  // Bind the order to the signed-in user (ignore any client-supplied userId).
  let sessionUserId: string | undefined;
  try {
    const { auth } = await import("../auth");
    sessionUserId = (await auth())?.user?.id;
  } catch {
    sessionUserId = undefined;
  }
  validated.userId = sessionUserId;

  return await db.$transaction(async (tx: any) => {
    // 1. Fetch branch to verify it is active or fallback to default active branch
    let branch = await tx.branch.findUnique({
      where: { id: validated.branchId },
    });

    if (!branch || !branch.isActive) {
      const activeBranch = await tx.branch.findFirst({
        where: { isActive: true },
      });
      if (activeBranch) {
        branch = activeBranch;
      }
    }

    if (!branch) {
      throw new Error("Branch is inactive or does not exist");
    }

    if (!branch.isActive) {
      throw new Error("Branch is inactive or does not exist");
    }

    const effectiveBranchId = branch.id;



    // 2. Fetch live items & branch menu items to verify availability and authoritative pricing
    const menuItemIds = validated.items.map((i) => i.menuItemId);
    const menuItems = await tx.menuItem.findMany({
      where: { id: { in: menuItemIds } },
    });

    const branchMenuItems = await tx.branchMenuItem.findMany({
      where: {
        branchId: effectiveBranchId,
        menuItemId: { in: menuItemIds },
      },
    });


    const pricingInput = [];
    const resolvedMenuItems: Record<string, any> = {};

    for (const cartItem of validated.items) {
      const liveItem = menuItems.find((m: any) => m.id === cartItem.menuItemId);
      if (!liveItem) {
        throw new Error(`Menu item ${cartItem.menuItemId} does not exist`);
      }

      if (!liveItem.isAvailable) {
        throw new Error(`Menu item ${liveItem.id} is unavailable`);
      }


      resolvedMenuItems[cartItem.menuItemId] = liveItem;

      const branchItem = branchMenuItems.find((b: any) => b.menuItemId === cartItem.menuItemId);
      if (branchItem && !branchItem.isAvailableAtBranch) {
        throw new Error(`Menu item "${liveItem.title}" is unavailable at this branch.`);
      }

      const authoritativeBasePrice = branchItem?.branchPriceOverride
        ? branchItem.branchPriceOverride.toString()
        : liveItem.basePrice.toString();

      pricingInput.push({
        basePrice: authoritativeBasePrice,
        quantity: cartItem.quantity,
        selectedModifiers: cartItem.selectedModifiers,
      });
    }

    // 3. Calculate authoritative server-side total
    const totalAmount = calculateOrderTotal(pricingInput);
    const orderNumber = `DF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    // 4. Create InstantOrder with initial status AWAITING_PAYMENT and PENDING paymentStatus
    const order = await tx.instantOrder.create({
      data: {
        orderNumber,
        branchId: effectiveBranchId,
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
      const liveItem = resolvedMenuItems[cartItem.menuItemId] || menuItems.find((m: any) => m.id === cartItem.menuItemId);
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


    const payable = computePayable(totalAmount, validated.fulfillmentType);

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalAmount,
      payable,
      status: order.status,
      paymentStatus: order.paymentStatus,
    };
  });
}

export async function verifyPaystackPaymentAction(reference: string) {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Paystack secret key is not configured");
  }

  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Paystack verification request failed: ${res.statusText}`);
  }

  const payload = await res.json();
  if (!payload.status || payload.data?.status !== "success") {
    throw new Error(payload.message || "Payment verification failed or transaction not successful");
  }

  const transactionRef: string = payload.data?.reference || reference;
  // The checkout sets ref === orderNumber, so it is the fallback when metadata is absent.
  const orderNumber: string = payload.data?.metadata?.orderNumber || transactionRef;

  // Shared with the webhook: idempotent, validates the paid amount, audits + broadcasts.
  const { processed } = await markOrderPaid({
    orderNumber,
    reference: transactionRef,
    paidKobo: payload.data?.amount,
  });

  return {
    success: true,
    reference: transactionRef,
    orderNumber,
    updatedCount: processed,
  };
}
