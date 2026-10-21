"use client";

import React, { useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCart } from "@/lib/cart-store";
import { CheckoutOrderSummary } from "./CheckoutOrderSummary";
import {
  FulfillmentSelector,
  FulfillmentData,
} from "./FulfillmentSelector";
import { PaymentPanel } from "./PaymentPanel";
import { PaymentFailedBanner } from "./PaymentFailedBanner";
import { openPaystackModal } from "@/lib/paystack";
import { createInstantOrderAction, verifyPaystackPaymentAction } from "@/actions/orders";

export const CheckoutClient: React.FC<{ userEmail?: string | null; paystackPublicKey?: string }> = ({ userEmail, paystackPublicKey }) => {
  const router = useRouter();
  const { items, subtotal, clearCart } = useCart();

  const [fulfillment, setFulfillment] = useState<FulfillmentData>({
    type: "DELIVERY",
    address: "",
    aptFloor: "",
    contactPhone: "",
    branchId: "br_1",
    tableNumber: "",
  });

  const [errors, setErrors] = useState<Partial<Record<keyof FulfillmentData, string>>>({});
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentFailed, setPaymentFailed] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [orderId, setOrderId] = useState<string | null>(null);

  // Delivery fee logic: Flat ₦1,500 for delivery, ₦0 for Pickup/Dine-in
  const deliveryFee = fulfillment.type === "DELIVERY" ? 1500 : 0;

  // Validate fields based on fulfillment type
  const validate = useCallback((): boolean => {
    const newErrors: Partial<Record<keyof FulfillmentData, string>> = {};

    if (fulfillment.type === "DELIVERY") {
      if (!fulfillment.address?.trim()) {
        newErrors.address = "Please enter your delivery address";
      }
      if (!fulfillment.contactPhone?.trim()) {
        newErrors.contactPhone = "Please provide a contact phone number";
      } else if (fulfillment.contactPhone.trim().length < 10) {
        newErrors.contactPhone = "Please enter a valid phone number";
      }
    } else if (fulfillment.type === "PICKUP") {
      if (!fulfillment.branchId) {
        newErrors.branchId = "Please select a pick-up branch";
      }
    } else if (fulfillment.type === "DINE_IN") {
      if (!fulfillment.tableNumber?.trim()) {
        newErrors.tableNumber = "Please enter your table number";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [fulfillment]);

  const handlePay = async () => {
    setPaymentFailed(false);
    if (!validate()) return;

    setIsProcessing(true);

    try {
      // 1. Create InstantOrder in database with initial status AWAITING_PAYMENT
      const orderInput = {
        branchId: fulfillment.branchId || "br_1",
        fulfillmentType: fulfillment.type,
        deliveryAddress: fulfillment.address || undefined,
        tableNumber: fulfillment.tableNumber || undefined,
        guestEmail: userEmail || "customer@defoodiescity.com",
        guestPhone: fulfillment.contactPhone || undefined,
        items: items.map((item) => ({
          menuItemId: item.menuItemId,
          quantity: item.quantity,
          selectedModifiers: (item.selectedModifiers || []).map((m) => ({
            name: m.optionName || m.groupName,
            priceDelta: String(m.priceDelta),
          })),
        })),
      };

      const createdOrder = await createInstantOrderAction(orderInput);
      // Server-authoritative amount (items re-priced from DB + delivery fee + tax)
      const totalInKobo = createdOrder.payable.totalKobo;

      const pKey = paystackPublicKey || process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || "";

      // 2. Open Paystack Inline Checkout popup modal
      await openPaystackModal({
        key: pKey,
        email: userEmail || "customer@defoodiescity.com",
        amount: totalInKobo,
        ref: createdOrder.orderNumber,
        metadata: {
          orderId: createdOrder.orderId,
          orderNumber: createdOrder.orderNumber,
        },
        onSuccess: async (reference) => {
          try {
            // 3. Verify payment server-side via Paystack API
            await verifyPaystackPaymentAction(reference);

            setOrderId(createdOrder.orderNumber);
            setOrderSuccess(true);

            router.push(`/orders?o=${encodeURIComponent(createdOrder.orderNumber)}`);
            clearCart();
          } catch (err) {
            console.error("Paystack verification error:", err);
            setPaymentFailed(true);
          } finally {
            setIsProcessing(false);
          }
        },
        onClose: () => {
          setIsProcessing(false);
          setPaymentFailed(true);
        },
      });
    } catch (err) {
      console.error("Order initialization failed:", err);
      setIsProcessing(false);
      setPaymentFailed(true);
    }
  };

  const handleRetryPayment = () => {
    setPaymentFailed(false);
    handlePay();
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
            background: "rgba(209,179,255,0.15)",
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
          Your order <strong style={{ color: "var(--brand-on-surface)" }}>#{orderId}</strong> has been sent to our kitchen. We&apos;ll notify you once it&apos;s ready!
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

        <div className="flex flex-col sm:flex-row gap-3 w-full">
          <Link
            href="/orders"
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
      <PaymentFailedBanner
        show={paymentFailed}
        onRetry={handleRetryPayment}
      />

      {/* Two-column layout on Desktop, stacked on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Order Summary */}
        <div className="lg:col-span-7">
          <CheckoutOrderSummary items={items} />
        </div>

        {/* Right Column: Fulfillment + Payment */}
        <div className="lg:col-span-5 space-y-6">
          <FulfillmentSelector
            value={fulfillment}
            onChange={(newFulfillment) => {
              setFulfillment(newFulfillment);
              // Clear error when user changes field
              setErrors({});
            }}
            errors={errors}
          />

          <PaymentPanel
            subtotal={subtotal}
            deliveryFee={deliveryFee}
            isProcessing={isProcessing}
            disabled={items.length === 0}
            onPay={handlePay}
          />
        </div>
      </div>
    </div>
  );
};

