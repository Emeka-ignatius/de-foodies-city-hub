"use server";

import { Prisma, PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { db } from "../lib/db";
import { isSoldOut } from "../lib/branch-availability";
import { assertTableOrderable } from "../lib/tables-service";
import { calculateOrderTotal, computePayable } from "../lib/pricing";
import { markOrderPaid } from "../lib/order-service";
import { CreateOrderSchema, CreateOrderInput } from "../lib/schemas/orders";
import { OrderRuleError, type OrderFailure, type PaymentFailure } from "../lib/order-errors";

export type CreateOrderResult =
  | ({ ok: true } & Awaited<ReturnType<typeof createInstantOrderOrThrow>>)
  | OrderFailure;

/**
 * Creates the order, or tells the customer exactly why not. Rule failures (sold out, branch closed…) come back
 * as `{ ok: false, code, message, menuItemIds }` because a thrown message would be hidden in production.
 */
export async function createInstantOrderAction(input: CreateOrderInput): Promise<CreateOrderResult> {
  try {
    return { ok: true, ...(await createInstantOrderOrThrow(input)) };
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

async function createInstantOrderOrThrow(input: CreateOrderInput) {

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

    if (!branch || !branch.isActive) {
      throw new OrderRuleError("BRANCH_CLOSED", "We're not taking orders right now. Please try again shortly.");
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
    const problems: { code: "ITEM_SOLD_OUT" | "ITEM_UNAVAILABLE" | "ITEM_NOT_FOUND"; id: string; title: string }[] = [];

    for (const cartItem of validated.items) {
      const liveItem = menuItems.find((m: any) => m.id === cartItem.menuItemId);
      if (!liveItem) {
        problems.push({ code: "ITEM_NOT_FOUND", id: cartItem.menuItemId, title: "An item in your cart" });
        continue;
      }
      if (!liveItem.isAvailable) {
        problems.push({ code: "ITEM_UNAVAILABLE", id: liveItem.id, title: liveItem.title });
        continue;
      }

      resolvedMenuItems[cartItem.menuItemId] = liveItem;

      const branchItem = branchMenuItems.find((b: any) => b.menuItemId === cartItem.menuItemId);
      if (branchItem && isSoldOut(branchItem.soldOutUntil)) {
        problems.push({ code: "ITEM_SOLD_OUT", id: liveItem.id, title: liveItem.title });
        continue;
      }
      if (branchItem && !branchItem.isAvailableAtBranch) {
        problems.push({ code: "ITEM_UNAVAILABLE", id: liveItem.id, title: liveItem.title });
        continue;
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

    if (problems.length > 0) {
      const ids = problems.map((p) => p.id);
      if (problems.length === 1) {
        const p = problems[0];
        const message =
          p.code === "ITEM_SOLD_OUT"
            ? `"${p.title}" is sold out for today.`
            : p.code === "ITEM_NOT_FOUND"
              ? "An item in your cart is no longer on our menu."
              : `"${p.title}" isn't available right now.`;
        throw new OrderRuleError(p.code, message, ids);
      }
      const allSoldOut = problems.every((p) => p.code === "ITEM_SOLD_OUT");
      throw new OrderRuleError(
        allSoldOut ? "ITEM_SOLD_OUT" : "ITEM_UNAVAILABLE",
        `${problems.length} items in your cart are no longer available: ${problems.map((p) => p.title).join(", ")}.`,
        ids
      );
    }

    // Dine-in: the table must be one an admin set up at THIS branch, and be free (or already this customer's).
    // The label comes from the table, never from the browser, so nobody can invent a table.
    let table: { id: string; label: string } | null = null;
    if (validated.fulfillmentType === "DINE_IN") {
      if (!validated.tableId) throw new OrderRuleError("TABLE_REQUIRED", "Please choose your table.");
      const check = await assertTableOrderable(tx, {
        tableId: validated.tableId,
        branchId: effectiveBranchId,
        userId: validated.userId,
      });
      if (!check.ok) throw new OrderRuleError("TABLE_UNAVAILABLE", check.error);
      table = check.table;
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
        tableId: table?.id,
        tableNumber: table?.label,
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

export type VerifyPaymentResult =
  | { success: true; reference: string; orderNumber: string; updatedCount: number }
  | PaymentFailure;

/**
 * Confirms a payment with Paystack. Expected outcomes come back as a result (not a thrown error) so the
 * customer sees the real situation, which matters most here: they may already have been charged.
 */
export async function verifyPaystackPaymentAction(reference: string): Promise<VerifyPaymentResult> {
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
  }).catch(() => null);

  if (!res || !res.ok) {
    // Can't reach Paystack, so we simply don't know. Never imply the payment failed.
    return { success: false, code: "UNAVAILABLE", message: "We couldn't confirm your payment right now." };
  }

  const payload = await res.json();
  if (!payload.status || payload.data?.status !== "success") {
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
      paidKobo: payload.data?.amount,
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
