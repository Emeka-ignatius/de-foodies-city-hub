import { Prisma, PaymentStatus, FulfillmentStatus } from "@prisma/client";
import { db } from "./db";
import { newOrderNumber } from "./order-number";
import { isSoldOut } from "./branch-availability";
import { resolveModifiers } from "./modifiers";
import { getEnabledFulfillmentTypes } from "./features";
import { assertTableOrderable } from "./tables-service";
import { calculateOrderTotal, computePayable, dishPack, packCharge } from "./pricing";
import { CreateOrderSchema, CreateOrderInput } from "./schemas/orders";
import { OrderRuleError } from "./order-errors";
import { isLiveDeliveryPricing, priceDelivery, verifyLocation } from "./delivery-pricing";
import { resolveOrderContact } from "./order-contact";
import { guestTrackingToken, trackingPath } from "./guest-access";
import { hit, LIMITS } from "./rate-limit";
import { claimPromo } from "./promo-service";
import { orderAttribution } from "./attribution";
import { openStatus, whenText } from "./branch-hours";
import { activePause, hoursWithPause, takesOrders } from "./branch-pause";

/**
 * Extra settings for orders that do not come through the normal checkout.
 * Lives in lib/ (not in a "use server" file) on purpose: anything exported from an actions file can be called
 * from the browser, and these options must only ever be set by our own server code.
 */
export interface CreateOrderOptions {
  /** A pre-order from the coming-soon page: guest, delivery only, held for opening day */
  preorder?: { area?: string };
}

/**
 * Builds the order with prices read from the menu (never from the browser) and the totals computed on the server.
 * Throws OrderRuleError for problems the customer can act on (sold out, closed, bad table…).
 */
export async function createOrderOrThrow(input: CreateOrderInput, opts: CreateOrderOptions = {}) {
  const validated = CreateOrderSchema.parse(input);
  const preorder = opts.preorder;

  if (preorder) {
    // Pre-orders are guest orders, so there is no session to bind and the normal fulfillment switches don't apply.
    validated.userId = undefined;
    validated.fulfillmentType = "DELIVERY";
    validated.marketingConsent = false; // pre-orders have their own sign-up form; consent isn't asked here
  } else {
    // Bind the order to the signed-in user (ignore any client-supplied userId).
    let sessionUserId: string | undefined;
    try {
      const { auth } = await import("../auth");
      sessionUserId = (await auth())?.user?.id;
    } catch {
      sessionUserId = undefined;
    }
    validated.userId = sessionUserId;

    // Pickup / dine-in are switched off until the business has a physical space.
    const enabledTypes = await getEnabledFulfillmentTypes();
    if (!enabledTypes.includes(validated.fulfillmentType)) {
      throw new OrderRuleError(
        "FULFILLMENT_UNAVAILABLE",
        "That way of ordering isn't available yet. Please choose delivery."
      );
    }

    // Who is ordering. Guests must leave name, phone and email (that is what lets us follow the order up); a signed-in
    // customer's details come from their account. Checked on the server because the form can be skipped.
    const account = sessionUserId
      ? await db.user.findUnique({ where: { id: sessionUserId }, select: { name: true, email: true, phone: true } })
      : null;
    const contact = resolveOrderContact(
      { name: validated.guestName, email: validated.guestEmail, phone: validated.guestPhone },
      account,
      { delivery: validated.fulfillmentType === "DELIVERY" }
    );
    if (!contact.ok) throw new OrderRuleError("INVALID_ORDER", contact.message);
    validated.guestName = contact.name || undefined;
    validated.guestEmail = contact.email;
    validated.guestPhone = contact.phone ?? undefined;

    // Each unpaid order is a row we keep, so one email address can't be used to flood the database.
    if (!sessionUserId && !hit(`order-create:email:${contact.email}`, LIMITS.guestOrderPerEmail)) {
      throw new OrderRuleError("RATE_LIMITED", "You've started a lot of orders. Please finish one of them, or message us on WhatsApp.");
    }
  }

  // Delivery is priced per address, from the map point our own address search signed, for the courier the customer
  // picked (Chowdeck's live quote or our rider's distance band). Done before the transaction because it's a network
  // call. Falls back to the other courier, then the standard fee, if the pick can't be priced.
  let delivery: Awaited<ReturnType<typeof priceDelivery>> | null = null;
  if (validated.fulfillmentType === "DELIVERY") {
    if (isLiveDeliveryPricing() && !verifyLocation(validated.deliveryLocation)) {
      throw new OrderRuleError(
        "ADDRESS_NOT_LOCATED",
        validated.deliveryLocation ? "Your address search has expired. Please search your address again." : "Search your delivery address first so we can price your delivery."
      );
    }
    delivery = await priceDelivery(validated.deliveryLocation, {
      branchId: validated.branchId,
      courier: validated.deliveryCourier,
      // Normal checkout: the nearest kitchen that can cook the cart (pre-orders all go to the main kitchen).
      route: preorder ? undefined : { menuItemIds: validated.items.map((i) => i.menuItemId), when: validated.when },
    });
    if (delivery.closedNow) {
      throw new OrderRuleError(
        "KITCHEN_CLOSED",
        `Our kitchens have just closed. Our ${delivery.closedNow.branchName} kitchen starts cooking ${whenText(delivery.closedNow.at)}: search your address again and choose that time to order ahead.`
      );
    }
  }
  const now = new Date();

  return await db.$transaction(async (tx: any) => {
    // 1. The branch: the kitchen delivery routing chose, or the one picked for pickup / dine-in. Falls back to the
    //    first active branch if it's gone.
    const routedBranchId = delivery?.branchId ?? null;
    let branch = await tx.branch.findUnique({
      where: { id: routedBranchId ?? validated.branchId },
    });

    if (!branch || !takesOrders(branch, now)) {
      const open = await tx.branch.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } });
      const activeBranch = open.find((b: any) => takesOrders(b, now));
      if (activeBranch) {
        branch = activeBranch;
      }
    }

    // A pre-order is for opening day, so it only needs a branch to exist, not one that is open right now.
    if (preorder && !branch) {
      branch = await tx.branch.findFirst({ orderBy: { createdAt: "asc" } });
    }

    if (!branch || (!preorder && !takesOrders(branch, now))) {
      const p = branch ? activePause(branch, now) : null;
      throw new OrderRuleError(
        "BRANCH_CLOSED",
        `We're not taking orders right now.${p?.note ? ` ${p.note}` : ""}${p?.until ? ` We're back ${whenText(p.until, now)}.` : ""}`
      );
    }

    const effectiveBranchId = branch.id;

    // Opening hours. Routed deliveries were already matched to an open kitchen (or the customer chose "later").
    // Otherwise a closed branch only takes the order when the customer agreed to have it cooked when it opens.
    let scheduledFor: Date | null = delivery?.scheduledFor ?? null;
    if (!preorder && !routedBranchId) {
      const st = openStatus(hoursWithPause(branch, now), now);
      if (!st.open) {
        if (validated.when === "later" && st.next && validated.fulfillmentType !== "DINE_IN") {
          scheduledFor = st.next;
        } else {
          throw new OrderRuleError(
            "KITCHEN_CLOSED",
            st.next
              ? `Our ${branch.name} kitchen is closed right now. It starts cooking ${whenText(st.next, now)}.${validated.fulfillmentType === "DINE_IN" ? "" : " Choose that time, or another branch."}`
              : `Our ${branch.name} kitchen isn't taking orders right now.`
          );
        }
      }
    }

    // 2. Fetch live items & branch menu items to verify availability and authoritative pricing
    const menuItemIds = validated.items.map((i) => i.menuItemId);
    const menuItems = await tx.menuItem.findMany({
      where: { id: { in: menuItemIds } },
      include: { modifierGroups: { include: { options: true } }, category: { select: { slug: true } } },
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

    // What the customer picked, re-read from the menu: prices never come from the browser.
    const resolvedModifiers = new Map<number, { name: string; priceDelta: string }[]>();

    for (const [index, cartItem] of validated.items.entries()) {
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

      const picked = resolveModifiers(liveItem, cartItem.selectedModifiers);
      if (!picked.ok) throw new OrderRuleError("INVALID_ORDER", picked.error, [liveItem.id]);
      resolvedModifiers.set(index, picked.modifiers);

      pricingInput.push({
        basePrice: authoritativeBasePrice,
        quantity: cartItem.quantity,
        selectedModifiers: picked.modifiers,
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
    // Takeaway packs, from the live menu (never the browser): own packs per portion + one shared pack for loose items.
    const packFee = packCharge(
      validated.items.map((ci) => {
        const m = resolvedMenuItems[ci.menuItemId];
        return { pack: m ? dishPack({ slug: m.slug, categorySlug: m.category?.slug, isCombo: m.isBentoCombo, packFee: m.packFee }) : null, quantity: ci.quantity };
      }),
      validated.fulfillmentType
    );
    // Promo or referral code: checked here, against the real food total, whatever the browser showed.
    const promo = validated.promoCode
      ? await claimPromo(tx, {
          code: validated.promoCode,
          food: Number(totalAmount),
          customer: { userId: validated.userId, email: validated.guestEmail, phone: validated.guestPhone },
        })
      : null;
    const orderNumber = newOrderNumber();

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
        marketingConsent: validated.marketingConsent === true,
        paymentStatus: PaymentStatus.PENDING,
        status: FulfillmentStatus.AWAITING_PAYMENT,
        totalAmount,
        packFee,
        ...(promo ? { promoCodeId: promo.id, promoCode: promo.code, discount: promo.discount } : {}),
        ...orderAttribution(validated.visit),
        ...(delivery
          ? {
              deliveryFee: delivery.feeNaira,
              deliveryLat: delivery.point?.lat ?? null,
              deliveryLng: delivery.point?.lng ?? null,
              deliveryCourier: delivery.courier,
            }
          : {}),
        ...(preorder ? { isPreorder: true, preorderHold: true, deliveryArea: preorder.area ?? null } : {}),
        ...(scheduledFor ? { scheduledFor } : {}),
      },
    });

    // A signed-in customer who ticks the box has opted in on their account too. Leaving it unticked never turns it off.
    if (validated.userId && validated.marketingConsent === true) {
      await tx.user.updateMany({
        where: { id: validated.userId, marketingConsent: false },
        data: { marketingConsent: true, marketingConsentAt: new Date() },
      });
    }

    // 5. Create immutable snapshots for each line item
    for (let i = 0; i < validated.items.length; i++) {
      const cartItem = validated.items[i];
      const liveItem = resolvedMenuItems[cartItem.menuItemId] || menuItems.find((m: any) => m.id === cartItem.menuItemId);
      const branchItem = branchMenuItems.find((b: any) => b.menuItemId === cartItem.menuItemId);

      const basePriceStr = branchItem?.branchPriceOverride
        ? branchItem.branchPriceOverride.toString()
        : liveItem.basePrice.toString();

      const modifiers = resolvedModifiers.get(i) ?? [];
      let unitPrice = new Prisma.Decimal(basePriceStr);
      for (const mod of modifiers) {
        unitPrice = unitPrice.add(new Prisma.Decimal(mod.priceDelta));
      }

      await tx.instantOrderItem.create({
        data: {
          orderId: order.id,
          menuItemId: liveItem.id,
          itemNameSnapshot: liveItem.title,
          unitPriceSnapshot: unitPrice,
          modifiersSnapshotJson: JSON.stringify(modifiers),
          quantity: cartItem.quantity,
        },
      });
    }

    const payable = computePayable(totalAmount, validated.fulfillmentType, delivery?.feeNaira, packFee, promo?.discount);

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      totalAmount,
      payable,
      /** Who will deliver (may differ from the customer's pick if that courier couldn't price it) */
      deliveryCourier: delivery?.courier ?? null,
      /** The kitchen cooking it, and when it starts if the customer chose later */
      branchName: branch.name as string,
      scheduledFor: scheduledFor?.toISOString() ?? null,
      scheduledText: scheduledFor ? whenText(scheduledFor, now) : null,
      /** Where to follow this order. A guest's link carries a signature, since they have no account to sign in to. */
      trackPath: trackingPath(order.orderNumber, { guest: !validated.userId }),
      /** True when this order has no account behind it: checkout then offers to save the details */
      isGuest: !validated.userId,
      /** Proves to the server that this browser placed the guest order (used by "Save my details") */
      guestToken: validated.userId ? null : guestTrackingToken(order.orderNumber),
      status: order.status,
      paymentStatus: order.paymentStatus,
    };
  });
}
