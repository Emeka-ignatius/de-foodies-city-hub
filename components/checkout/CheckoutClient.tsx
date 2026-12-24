"use client";

import React, { useState, useCallback, useEffect, useRef } from "react";
import { packCharge } from "@/constants/pricing";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCart } from "@/lib/cart-store";
import { CheckoutOrderSummary } from "./CheckoutOrderSummary";
import {
  FulfillmentSelector,
  FulfillmentData,
  type FulfillmentType,
  type BranchOption,
  type TableOption,
} from "./FulfillmentSelector";
import { PaymentPanel } from "./PaymentPanel";
import { CustomerDetails, type CustomerData, type CustomerErrors } from "./CustomerDetails";
import { SaveDetailsCard } from "./SaveDetailsCard";
import { PromoField } from "./PromoField";
import { usePromo } from "@/hooks/use-promo";
import { currentVisit } from "@/lib/visit-store";
import { PaymentFailedBanner, type CheckoutNoticeData } from "./PaymentFailedBanner";
import { openPaystackModal } from "@/lib/paystack";
import { cartParams, metaTrack } from "@/lib/meta-pixel";
import { footprint, visitIds } from "@/lib/footprints";
import { validateCustomer } from "@/lib/checkout-validation";
import { PREP_RANGE } from "@/lib/prep-time";
import { SiteStatusBanner } from "@/components/SiteStatusBanner";
import { refreshSiteStatus, useSiteStatus } from "@/lib/site-status-client";
import { statusCopy, type SiteStatus } from "@/lib/branch-pause";
import { createInstantOrderAction, verifyPaystackPaymentAction } from "@/actions/orders";
import { getAvailableTablesAction } from "@/actions/tables";

/** What we already know about a signed-in customer (null for a guest: no account is needed to order) */
export interface CheckoutAccount {
  name: string;
  email: string;
  phone: string;
}

export const CheckoutClient: React.FC<{
  account?: CheckoutAccount | null;
  paystackPublicKey?: string;
  branches: BranchOption[];
  fulfillmentTypes: FulfillmentType[];
  /** What the kitchen is doing when the page loaded; kept up to date while it's open */
  initialStatus?: SiteStatus;
}> = ({ account = null, paystackPublicKey, branches, fulfillmentTypes, initialStatus = { kind: "open" } }) => {
  const router = useRouter();
  const status = useSiteStatus(initialStatus) ?? initialStatus;
  const closed = status.kind === "stopped";
  const { items, subtotal, clearCart, removeItem, markUnavailable, delivery, setDeliveryAddress, setDeliveryLocation } = useCart();
  const signedIn = !!account;

  // Meta ads: "started checkout", once per visit to this page (the cart can fill in just after the page opens).
  const checkoutTracked = useRef(false);
  useEffect(() => {
    if (checkoutTracked.current || items.length === 0) return;
    checkoutTracked.current = true;
    metaTrack("InitiateCheckout", cartParams(items, subtotal));
    footprint("checkout_start", { value: subtotal, path: "/checkout" });
  }, [items, subtotal]);

  // Address and price come from the cart (where the customer may already have entered them); the rest is local.
  const [fulfillmentBase, setFulfillment] = useState<FulfillmentData>({
    type: "DELIVERY",
    aptFloor: "",
    branchId: (branches.find((b) => b.open !== false) ?? branches[0])?.id ?? "",
    tableId: "",
  });
  const fulfillment: FulfillmentData = { ...fulfillmentBase, address: delivery.address, location: delivery.located };
  const [customer, setCustomer] = useState<CustomerData>({
    name: account?.name ?? "",
    phone: account?.phone ?? "",
    email: account?.email ?? "",
    marketing: false, // opt-in: never ticked for them
  });
  const promo = usePromo({ food: subtotal, email: account?.email ?? customer.email, phone: customer.phone });
  const [customerErrors, setCustomerErrors] = useState<CustomerErrors>({});
  const [tables, setTables] = useState<TableOption[] | null>(null);

  const [errors, setErrors] = useState<Partial<Record<keyof FulfillmentData, string>>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [notice, setNotice] = useState<(CheckoutNoticeData & { action?: "retry" | "removeUnavailable" }) | null>(null);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);
  /** A guest's finished order: where to follow it, and the proof that lets them save their details */
  const [guestOrder, setGuestOrder] = useState<{ trackPath: string; token: string } | null>(null);
  /** Where the paid order is cooked and, if the customer chose later, when it starts */
  const [placed, setPlaced] = useState<{ branchName: string; scheduledText: string | null } | null>(null);

  // Dine-in: show this branch's tables and keep them fresh (another party may sit down while you browse).
  const dineInBranch = fulfillmentBase.type === "DINE_IN" ? (fulfillmentBase.branchId ?? "") : "";
  const refreshTables = useCallback(async () => {
    if (!dineInBranch) return;
    try {
      const list = await getAvailableTablesAction(dineInBranch);
      setTables(list);
      // A table that has just been taken can no longer stay selected.
      setFulfillment((f) => (f.tableId && list.find((t) => t.id === f.tableId)?.state === "occupied" ? { ...f, tableId: "" } : f));
    } catch {
      // keep what we have; the server re-checks the table when the order is placed anyway
    }
  }, [dineInBranch]);

  useEffect(() => {
    if (!dineInBranch) return;
    setTables(null);
    refreshTables();
    const timer = setInterval(refreshTables, 20_000);
    return () => clearInterval(timer);
  }, [dineInBranch, refreshTables]);

  // Anything the kitchen can no longer make must come out of the cart before paying.
  const unavailableItems = items.filter((i) => !i.isAvailable);
  const hasUnavailable = unavailableItems.length > 0;

  // Delivery is priced for the searched address and the courier picked (the server quotes it again when the order is made).
  const deliveryPending = fulfillment.type === "DELIVERY" && !fulfillment.location;
  const deliveryFee = fulfillment.type === "DELIVERY" ? (fulfillment.location?.feeNaira ?? 0) : 0;
  // Takeaway packs (none for dine-in). The server works this out again from the live menu.
  const packFee = packCharge(items.map((i) => ({ pack: i.pack, quantity: i.quantity })), fulfillment.type);

  // Validate fields based on fulfillment type. Returns what's missing, in the order the fields appear.
  const validate = (): { customer: CustomerErrors; fulfillment: Partial<Record<keyof FulfillmentData, string>> } => {
    const newErrors: Partial<Record<keyof FulfillmentData, string>> = {};
    const customerProblems = validateCustomer(customer, { signedIn, delivery: fulfillment.type === "DELIVERY" });

    if (fulfillment.type === "DELIVERY") {
      if (!fulfillment.address?.trim()) {
        newErrors.address = "Please enter your delivery address";
      } else if (!fulfillment.location) {
        newErrors.address = "Press Search to price your delivery";
      }
    } else if (fulfillment.type === "PICKUP") {
      if (!fulfillment.branchId) {
        newErrors.branchId = "Please select a pick-up branch";
      }
    } else if (fulfillment.type === "DINE_IN") {
      if (!fulfillment.branchId) {
        newErrors.branchId = "Please select a branch";
      }
      if (!fulfillment.tableId) {
        newErrors.tableId = "Please choose your table";
      }
    }

    setErrors(newErrors);
    setCustomerErrors(customerProblems);
    return { customer: customerProblems, fulfillment: newErrors };
  };

  /** Tells the customer exactly what's left to fill in, and takes them to the first one. */
  const promptMissing = (all: { customer: CustomerErrors; fulfillment: Partial<Record<keyof FulfillmentData, string>> }) => {
    const missing = { ...all.customer, ...all.fulfillment };
    const todo: Record<string, string> = {
      name: "Enter your full name",
      phone: all.customer.phone?.includes("look right") ? "Check your phone number" : "Add a phone number",
      email: all.customer.email?.includes("look right") ? "Check your email address" : "Enter your email",
      address: missing.address === "Press Search to price your delivery" ? "Tap Search on your address to get the delivery price" : "Enter your delivery address",
      branchId: "Choose a branch",
      tableId: "Choose your table",
    };
    const keys = (["name", "phone", "email", "address", "branchId", "tableId"] as const).filter((k) => (missing as Record<string, string | undefined>)[k]);
    toast.error(keys.length > 1 ? "A few details are missing" : "One detail is missing", {
      id: "checkout-missing", // replaces the last one instead of stacking
      description: keys.map((k) => `• ${todo[k]}`).join("\n"),
      descriptionClassName: "whitespace-pre-line",
    });
    const el = document.querySelector<HTMLElement>(`[data-field="${keys[0]}"]`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.querySelector<HTMLElement>("input, select, button")?.focus({ preventScroll: true });
  };

  const handlePay = async () => {
    setNotice(null);
    if (hasUnavailable) {
      setNotice({
        kind: "warning",
        title: "Some items are no longer available",
        message: `${unavailableItems.map((i) => i.title).join(", ")} can't be ordered right now. Remove ${unavailableItems.length > 1 ? "them" : "it"} from your cart to continue.`,
        actionLabel: "Remove unavailable items",
        action: "removeUnavailable",
      });
      return;
    }
    const missing = validate();
    if (Object.keys(missing.customer).length + Object.keys(missing.fulfillment).length > 0) {
      footprint("checkout_issue", { label: `missing: ${[...Object.keys(missing.fulfillment), ...Object.keys(missing.customer)].join(", ")}`, path: "/checkout" });
      return promptMissing(missing);
    }

    setIsProcessing(true);

    // Step 1: create the order. Nothing has been charged at this point, so any failure here must say so.
    let created: Extract<Awaited<ReturnType<typeof createInstantOrderAction>>, { ok: true }>;
    try {
      const result = await createInstantOrderAction({
        branchId: fulfillment.branchId || branches[0]?.id || "",
        fulfillmentType: fulfillment.type,
        deliveryAddress: [fulfillment.address?.trim(), fulfillment.aptFloor?.trim()].filter(Boolean).join(", ") || undefined,
        deliveryLocation: fulfillment.type === "DELIVERY" ? fulfillment.location?.token : undefined,
        deliveryCourier: fulfillment.type === "DELIVERY" ? (fulfillment.location?.courier ?? undefined) : undefined,
        // Cooked now, or when the kitchen opens: the customer saw and chose this (the server checks it again).
        when:
          fulfillment.type === "DELIVERY"
            ? (fulfillment.location?.when ?? "now")
            : fulfillment.type === "PICKUP" && branches.find((b) => b.id === fulfillment.branchId)?.open === false
              ? "later"
              : "now",
        tableId: fulfillment.type === "DINE_IN" ? fulfillment.tableId || undefined : undefined,
        // Who the order is for. Signed in: the server uses the account's own name and email, whatever is sent here.
        guestName: customer.name.trim() || undefined,
        guestEmail: customer.email.trim() || undefined,
        guestPhone: customer.phone.trim() || undefined,
        marketingConsent: customer.marketing,
        promoCode: promo.discount > 0 ? promo.applied?.code : undefined,
        // The visit id ties this order to its footprints (Admin → Marketing → Visitors)
        visit: { ...currentVisit(), visitId: visitIds()?.visitId },
        items: items.map((item) => ({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          selectedModifiers: (item.selectedModifiers || []).map((m) => ({
            name: m.optionName || m.groupName,
            priceDelta: String(m.priceDelta),
          })),
        })),
      });

      if (!result.ok) {
        setIsProcessing(false);
        footprint("checkout_issue", { label: result.code, path: "/checkout" });
        if (result.code === "KITCHEN_CLOSED") {
          // Opening hours moved on while they were checking out: show fresh options rather than a dead end.
          if (fulfillment.type === "DELIVERY") setDeliveryLocation(null); // the address is searched again for fresh options
          router.refresh();
          setNotice({ kind: "warning", title: "That kitchen has just closed", message: `${result.message} You haven't been charged.` });
        } else if (result.code === "BRANCH_CLOSED") {
          // Nothing to retry: the page switches to the closed notice, with when we're back, and the cart stays saved.
          void refreshSiteStatus(0);
          setNotice({ kind: "warning", title: "We're not taking orders right now", message: `${result.message} Your cart is saved and you haven't been charged.` });
        } else if (result.code === "TABLE_UNAVAILABLE" || result.code === "TABLE_REQUIRED") {
          // Someone else got there first (or none was chosen): refresh the list so they can pick another.
          setFulfillment((f) => ({ ...f, tableId: "" }));
          refreshTables();
          setNotice({ kind: "warning", title: result.code === "TABLE_REQUIRED" ? "Choose your table" : "Table no longer available", message: `${result.message} You haven't been charged.` });
        } else if (result.code === "ADDRESS_NOT_LOCATED") {
          setFulfillment((f) => ({ ...f, location: null }));
          setNotice({ kind: "warning", title: "Search your address again", message: `${result.message} You haven't been charged.` });
        } else if (result.code === "PROMO_INVALID") {
          promo.reject(result.message);
          setNotice({ kind: "warning", title: "Your code wasn't applied", message: `${result.message} We've taken it off, so check the new total before you pay. You haven't been charged.` });
        } else if (result.code === "INVALID_ORDER") {
          setNotice({ kind: "error", title: "Check your order details", message: result.message });
        } else if (result.code === "RATE_LIMITED" || result.code === "FULFILLMENT_UNAVAILABLE") {
          setNotice({ kind: "warning", title: "We couldn't start your order", message: `${result.message} You haven't been charged.` });
        } else {
          // Sold out / unavailable / removed: flag exactly those items in the cart and offer the fix.
          result.menuItemIds.forEach((id) => markUnavailable(id));
          setNotice({
            kind: "warning",
            title: result.code === "ITEM_SOLD_OUT" && result.menuItemIds.length === 1 ? "Sold out for today" : "Some items are no longer available",
            message: `${result.message} Remove ${result.menuItemIds.length > 1 ? "them" : "it"} from your cart to continue. You haven't been charged.`,
            actionLabel: "Remove unavailable items",
            action: "removeUnavailable",
          });
        }
        return;
      }
      created = result;
    } catch (err) {
      console.error("Order initialization failed:", err);
      setIsProcessing(false);
      setNotice({
        kind: "error",
        title: "We couldn't start your order",
        message: "Something went wrong on our side before any payment was taken. Please try again.",
        actionLabel: "Try again",
        action: "retry",
      });
      return;
    }

    // Step 2: take payment.
    footprint("payment_open", { value: Math.round(created.payable.totalKobo / 100), label: created.orderNumber, path: "/checkout" });
    const pKey = paystackPublicKey || process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || "";
    let settled = false; // Paystack can fire onClose after onSuccess; a successful payment must never look cancelled

    try {
      await openPaystackModal({
        key: pKey,
        email: account?.email ?? customer.email.trim(),
        amount: created.payable.totalKobo,
        ref: created.orderNumber,
        metadata: { orderId: created.orderId, orderNumber: created.orderNumber },
        onSuccess: async (reference) => {
          settled = true;
          // Step 3: confirm with Paystack. The customer has very likely been charged by now, so tell the truth.
          const orderLink = { linkHref: created.trackPath, linkLabel: "Check this order's status" };
          try {
            const verified = await verifyPaystackPaymentAction(reference);
            if (!verified.success) {
              footprint("payment_unconfirmed", { label: created.orderNumber, path: "/checkout" });
              setNotice({
                kind: "warning",
                title: "We couldn't confirm your payment yet",
                message: `${verified.message} If money left your account, please don't pay again: it usually confirms within a minute. If it doesn't, contact us with reference ${reference}.`,
                ...orderLink,
              });
              return;
            }
            // Before clearCart, while the lines are still here. The order number lets a server copy be matched later.
            metaTrack("Purchase", cartParams(items, created.payable.totalKobo / 100), created.orderNumber);
            footprint("purchase", { value: Math.round(created.payable.totalKobo / 100), label: created.orderNumber, path: "/checkout" });
            setOrderId(created.orderNumber);
            setPlaced({ branchName: created.branchName, scheduledText: created.scheduledText });
            setOrderSuccess(true);
            if (created.guestToken) {
              // A guest has no account to land in: stay here, show the confirmation and offer to save their details.
              setGuestOrder({ trackPath: created.trackPath, token: created.guestToken });
            } else {
              router.push(created.trackPath);
            }
            clearCart();
            promo.done();
          } catch (err) {
            console.error("Paystack verification error:", err);
            setNotice({
              kind: "warning",
              title: "We couldn't confirm your payment yet",
              message: `Something went wrong while confirming. If money left your account, please don't pay again: it usually confirms within a minute. If it doesn't, contact us with reference ${reference}.`,
              ...orderLink,
            });
          } finally {
            setIsProcessing(false);
          }
        },
        onClose: () => {
          if (settled) return;
          setIsProcessing(false);
          footprint("payment_cancel", { label: created.orderNumber, path: "/checkout" });
          setNotice({
            kind: "warning",
            title: "Payment not completed",
            message: "The payment window was closed before the payment finished. Your items are saved, so you can try again.",
            actionLabel: "Retry payment",
            action: "retry",
          });
        },
      });
    } catch (err) {
      console.error("Could not open payment window:", err);
      setIsProcessing(false);
      setNotice({
        kind: "error",
        title: "Couldn't open the payment window",
        message: "Check your connection and try again. Nothing has been charged.",
        actionLabel: "Try again",
        action: "retry",
      });
    }
  };

  const handleNoticeAction = () => {
    const action = notice?.action;
    setNotice(null);
    if (action === "removeUnavailable") {
      items.filter((i) => !i.isAvailable).forEach((i) => removeItem(i.cartLineId));
    } else if (action === "retry") {
      handlePay();
    }
  };

  // If cart is empty and order hasn't just succeeded, show empty checkout state
  if (items.length === 0 && !orderSuccess) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center">
        <div
          className="h-16 w-16 rounded-full flex items-center justify-center mb-4"
          style={{ background: "var(--brand-surface-high)", color: "var(--brand-secondary-text)" }}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        </div>
        <h1
          className="font-heading font-bold text-2xl mb-2"
          style={{ color: "var(--brand-on-surface)" }}
        >
          Your cart is empty
        </h1>
        <p
          className="text-sm max-w-sm mb-6"
          style={{ color: "var(--brand-secondary-text)" }}
        >
          You haven&apos;t added any items to your order yet. Explore our delicious menu to get started.
        </p>
        <Link
          href="/"
          className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center justify-center transition-opacity hover:opacity-90"
          style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}
        >
          Browse Menu
        </Link>
      </div>
    );
  }

  // Order success state overlay/confirmation view
  if (orderSuccess) {
    return (
      <div className="min-h-[75vh] flex flex-col items-center justify-center px-4 text-center max-w-md mx-auto">
        <div
          className="h-20 w-20 rounded-full flex items-center justify-center mb-6"
          style={{
            background: "rgba(242,159,5,0.15)",
            color: "var(--brand-primary)",
          }}
        >
          <svg
            width="36"
            height="36"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        <span
          className="text-xs font-bold uppercase tracking-widest px-3 py-1 rounded-full mb-3"
          style={{
            background: "var(--brand-surface-high)",
            color: "var(--brand-primary)",
          }}
        >
          Order Placed Successfully
        </span>

        <h1
          className="font-heading font-bold text-3xl mb-2"
          style={{ color: "var(--brand-on-surface)" }}
        >
          Thank you for your order!
        </h1>

        <p
          className="text-sm leading-relaxed mb-6"
          style={{ color: "var(--brand-secondary-text)" }}
        >
          Your order <strong style={{ color: "var(--brand-on-surface)" }}>#{orderId}</strong> {placed?.scheduledText ? (
            <>
              is booked at our {placed.branchName} kitchen. We&apos;ll start cooking it {placed.scheduledText}, and it&apos;s ready about {PREP_RANGE} later. We&apos;ll update you as it moves along.
            </>
          ) : (
            <>
              has been sent to our {branches.length > 1 && placed ? `${placed.branchName} ` : ""}kitchen. It&apos;s cooked fresh, so expect it in {PREP_RANGE}. We&apos;ll update you as it moves along.
            </>
          )}
        </p>

        <div
          className="w-full p-4 rounded-2xl mb-6 text-left"
          style={{
            background: "var(--brand-surface)",
            border: "1px solid var(--glass-border)",
          }}
        >
          <div className="flex items-center justify-between text-xs mb-2">
            <span style={{ color: "var(--brand-secondary-text)" }}>Fulfillment</span>
            <span className="font-bold" style={{ color: "var(--brand-on-surface)" }}>
              {fulfillment.type === "DELIVERY"
                ? "Home Delivery"
                : fulfillment.type === "PICKUP"
                  ? "Store Pickup"
                  : "Dine-in"}
            </span>
          </div>
          {fulfillment.type === "DELIVERY" && (
            <div className="flex items-start justify-between text-xs">
              <span style={{ color: "var(--brand-secondary-text)" }}>Address</span>
              <span
                className="font-medium text-right max-w-[200px]"
                style={{ color: "var(--brand-on-surface)" }}
              >
                {fulfillment.address}
              </span>
            </div>
          )}
        </div>

        {/* Guests: offered after paying, never before. The order is already placed either way. */}
        {guestOrder && orderId && customer.email && (
          <SaveDetailsCard orderNumber={orderId} guestToken={guestOrder.token} email={customer.email.trim().toLowerCase()} />
        )}

        <div className="flex flex-col sm:flex-row gap-3 w-full">
          <Link
            href={guestOrder?.trackPath ?? "/orders"}
            className="flex-1 h-12 rounded-xl font-bold text-sm inline-flex items-center justify-center transition-opacity hover:opacity-90 shadow-lg"
            style={{
              background: "var(--brand-primary)",
              color: "var(--brand-on-primary)",
            }}
          >
            Track Order Status →
          </Link>
          <Link
            href="/"
            className="flex-1 h-12 rounded-xl font-bold text-sm inline-flex items-center justify-center transition-opacity hover:opacity-90 border border-[var(--glass-border)]"
            style={{
              background: "rgba(255, 255, 255, 0.05)",
              color: "var(--brand-on-surface)",
            }}
          >
            Back to Menu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Back to menu header link */}
      <div className="mb-6 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-sm font-bold transition-opacity hover:opacity-80"
          style={{ color: "var(--brand-on-surface)" }}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          Back to Menu
        </Link>
        <span
          className="inline-flex items-center gap-1.5 text-xs font-bold"
          style={{ color: "var(--brand-secondary-text)" }}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{ color: "var(--brand-primary)" }}
          >
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          Secure Checkout
        </span>
      </div>

      {/* Payment failure alert banner per spec */}
      <PaymentFailedBanner notice={notice} onAction={handleNoticeAction} onDismiss={() => setNotice(null)} />

      {closed ? (
        <div data-testid="checkout-closed" className="mx-auto max-w-lg py-12 text-center">
          <h1 className="font-heading font-bold text-2xl mb-2" style={{ color: "var(--brand-on-surface)" }}>
            {statusCopy(status)?.title}
          </h1>
          <p className="text-sm mb-6" style={{ color: "var(--brand-secondary-text)" }}>
            {statusCopy(status)?.detail} Your cart is saved: come back then and everything will be here.
          </p>
          <Link href="/" className="h-12 px-6 rounded-xl font-bold text-sm inline-flex items-center justify-center transition-opacity hover:opacity-90" style={{ background: "var(--brand-primary)", color: "var(--brand-on-primary)" }}>
            Back to Menu
          </Link>
        </div>
      ) : (
      <>
      {/* Not cooking right now: said once, with when we start, before they fill anything in */}
      <SiteStatusBanner status={status} className="mb-6" />

      {/* Two-column layout on Desktop, stacked on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Order Summary */}
        <div className="lg:col-span-7">
          <CheckoutOrderSummary items={items} />
        </div>

        {/* Right Column: Details + Fulfillment + Payment */}
        <div className="lg:col-span-5 space-y-6">
          <CustomerDetails
            value={customer}
            onChange={(next) => {
              setCustomer(next);
              setCustomerErrors({});
            }}
            errors={customerErrors}
            signedIn={signedIn}
          />

          <FulfillmentSelector
            value={fulfillment}
            branches={branches}
            tables={tables}
            allowedTypes={fulfillmentTypes}
            menuItemIds={items.map((i) => i.menuItemId)}
            onChange={(next) => {
              // The address and its price live with the cart, so they're kept in step with it.
              if ((next.address ?? "") !== delivery.address) setDeliveryAddress(next.address ?? "");
              if ((next.location ?? null) !== delivery.located) setDeliveryLocation(next.location ?? null);
              // Tables belong to a branch: switching branch drops the old selection.
              setFulfillment((prev) => {
                const rest: FulfillmentData = { type: next.type, aptFloor: next.aptFloor, branchId: next.branchId, tableId: next.tableId };
                return next.branchId !== prev.branchId ? { ...rest, tableId: "" } : rest;
              });
              // Clear error when user changes field
              setErrors({});
            }}
            errors={errors}
          />

          <PaymentPanel
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            packFee={packFee}
            discount={promo.discount}
            promoField={<PromoField promo={promo} />}
            deliveryPending={deliveryPending}
            isProcessing={isProcessing}
            disabled={items.length === 0}
            onPay={handlePay}
          />
        </div>
      </div>
      </>
      )}
    </div>
  );
};

