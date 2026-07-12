# De-Foodies City Hub — System Architecture & UI/UX Design Specification

**Date:** 2026-07-12  
**Status:** Approved for Implementation Planning  
**Operating Model:** Single-Brand Hybrid Kitchen Hub (Instant Ordering v1, Catering v1.5, Scheduled Meal-Prep Subscriptions v2)

---

## 1. Executive Summary & Operating Model

De-Foodies City Hub operates as a **Single-Brand Hybrid Kitchen Hub** under one brand identity across one or more kitchen/branch locations. The platform supports three coexisting order types fulfilled from unified kitchen infrastructure:

1. **Instant Ordering (v1):** Real-time delivery, pickup, and table service fulfilled same-day (30–60 min).
2. **Event Catering (v1.5 — Schema Ready):** Custom-quoted bulk bookings for weddings, corporate events, and private functions with deposit and balance tracking.
3. **Scheduled Meal-Prep Subscriptions (v2 — Schema Ready):** Recurring weekly/monthly meal plans batch-prepped and delivered on a fixed cycle.

All three order types share core kitchen infrastructure (recipes, inventory, staff, delivery fleet) while operating as distinct operational and data workflows.

---

## 2. System Architecture & Relational Data Model (Prisma)

### 2.1 Authentication & Role-Based Access Control (RBAC)
* **Auth Layer:** Auth.js (NextAuth v5) providing secure authentication.
* **`User` Model:** Stores profile data, saved addresses, phone number, and role assignment.
* **`Role` Enum:**
  * `SYSTEM_ADMIN`: Platform owner; full control over configuration, financial audits, and staff assignments.
  * `ADMIN`: Branch manager; manages menu availability, pricing, and branch operations.
  * `KITCHEN_STAFF`: Kitchen personnel; authorized to update order prep states.
  * `DELIVERY_AGENT`: Delivery personnel; authorized to update last-mile dispatch and delivery states.
  * `CUSTOMER`: Authenticated customer profile.
* **Guest Checkout:** Unauthenticated visitors do not receive a user row. Guest checkout is supported via a nullable `userId` on `InstantOrder`, with guest contact details (`guestName`, `guestEmail`, `guestPhone`) captured directly on the order record.

### 2.2 Shared Kitchen & Branch Catalog
* **`Branch`:** First-class model (`id`, `name`, `address`, `phone`, `isActive`) representing kitchen locations.
* **`BranchMenuItem` (Join Table):** Maps items to locations (`id`, `branchId` [FK -> Branch], `menuItemId` [FK -> MenuItem], `isAvailableAtBranch` [Boolean, default true], `branchPriceOverride` [Decimal, nullable — falls back to MenuItem.basePrice if null]).
* **`Category`:** Menu navigation groups (`id`, `title`, `slug`, `displayOrder`, `isFeatured`).
* **`MenuItem`:** Core product model (`id`, `title`, `slug`, `description`, `basePrice` [Decimal], `imageUrl`, `isBentoCombo`, `isAvailable`, `prepTimeMinutes`, `categoryId` [FK -> Category]). Branch-agnostic shared recipe/photo catalog.
* **`ModifierGroup`:** Customization groups (`id`, `name`, `isRequired`, `minSelect`, `maxSelect`, `menuItemId`).
* **`ModifierOption`:** Individual choices (`id`, `name`, `priceDelta` [Decimal], `isAvailable`, `modifierGroupId`).

### 2.3 Phased Fulfillment Models & Historical Immutability

#### v1 — Instant Ordering (`InstantOrder` & `InstantOrderItem`)
* **Financial Precision:** All monetary amounts (`basePrice`, `priceDelta`, `totalAmount`, `unitPriceSnapshot`) use strict PostgreSQL `Decimal(10, 2)` (or integer kobo) to eliminate floating-point rounding drift.
* **Separation of Payment vs. Fulfillment State:**
  * `paymentStatus`: `PENDING | PAID | FAILED | REFUNDED` — owned strictly by webhook handlers.
  * `status` (Fulfillment): `AWAITING_PAYMENT | CONFIRMED | PREPARING | READY | OUT_FOR_DELIVERY | DELIVERED | CANCELLED`.
  * An order is created with `status: AWAITING_PAYMENT` and `paymentStatus: PENDING`. Only a verified payment webhook can atomically transition `AWAITING_PAYMENT -> CONFIRMED` and `PENDING -> PAID`.
* **Fulfillment Type & Branch Linkage:**
  * `fulfillmentType`: `DELIVERY | PICKUP | DINE_IN`
  * `deliveryAddress` and `tableNumber` are conditional/nullable based on `fulfillmentType`.
* **Database-Level Webhook Idempotency:**
  * `@unique` constraint on `InstantOrder.paymentReference` guarantees that duplicate webhook POSTs cannot re-trigger state mutations.
* **Order-Line Immutability Snapshots (`InstantOrderItem`):**
  * Stores relational foreign keys (`menuItemId`, `orderId`) alongside **immutable snapshot fields**: `itemNameSnapshot`, `unitPriceSnapshot` [Decimal], `modifiersSnapshotJson`, and `quantity`.
  * Guarantees that future menu price edits or modifier updates never alter historical order totals or customer receipts.
* **Staff Accountability Trail (`OrderStatusHistory`):**
  * Tracks every state change (`orderId`, `status`, `changedByUserId` [nullable — null when transition is triggered by a system process such as a payment webhook], `timestamp`, `note`) to audit staff actions and calculate real vs. estimated prep/delivery times.

---

## 3. UI/UX Architecture & GSAP Animation System

### 3.1 Design Aesthetic Foundation
* **Minimalism:** Clean whitespace and high-contrast typography put high-resolution food photography at the center of the experience.
* **Bento Grid UI:** Modular layout organizing menu categories, signature bundles, and combos into scannable blocks:
  * **Hero Combo Block (2x2 span):** Signature De-Foodies Combo with 1-tap pre-filled modifier modal.
  * **Quick Pick Blocks (1x1 / 2x1 span):** Fast add-ons, daily specials, and popular dishes.
* **Glassmorphic Accents:**
  * Frosted glass sticky header (`backdrop-blur-md bg-black/60 border-b border-white/10`).
  * Translucent floating cart bar showing live item count and total price.
  * **Contrast Guardrail:** All glassmorphic badges layered over food photography enforce high-contrast backing (`bg-neutral-900/85 text-white border border-white/20 backdrop-blur-md`) guaranteeing WCAG AA/AAA legibility across bright and dark dish photography.

### 3.2 UI Exception & Edge States
1. **Branch Closed State (`Branch.isActive = false`):**
   * Displays a prominent top-level glassmorphic banner across the Bento Grid header: *"This location is currently closed for orders."*
2. **Unavailable Item State (`MenuItem.isAvailable = false`):**
   * Items remain visible in the Bento Grid to showcase full menu offerings, but render with desaturated grayscale styling (`grayscale opacity-60`), disabled pointer events, and a *"Sold Out Today"* badge.
3. **Payment Failure & Recovery State (`paymentStatus = FAILED`):**
   * Customers returning from an aborted or failed payment gateway session land on `/checkout/payment-failed?order=...`.
   * **Zero Cart Loss:** Cart contents and customized modifiers remain preserved in local storage/server state. The UI offers a clear explanation and a 1-click *"Retry Payment"* action.
4. **Empty Cart State:**
   * Features a clean illustration, friendly prompt (*"Your plate is waiting! Pick a signature Bento combo to start"*), and a 1-click CTA button smoothly scrolling to the Bento Grid.

### 3.3 GSAP Animation Engine
* **Page Choreography:** Staggered entrance of Bento Grid cards using `gsap.timeline()` with hardware-accelerated transforms (`will-change: transform`).
* **Category Transitions:** Uses `GSAP Flip` for layout-preserving reflows when switching between menu categories.
* **Responsive & Reduced Motion:** Uses `gsap.matchMedia()` to respect user OS `prefers-reduced-motion` settings automatically.

---

## 4. Backend Server Actions, Webhooks & Real-Time Kitchen Dispatch

### 4.1 Type-Safe Server Actions (Next.js 15 + Zod)
* **`createInstantOrderAction(input: CreateOrderInput)`**:
  * Validates branch availability, item availability, and modifier selections using Zod.
  * Recalculates exact pricing server-side using Decimal arithmetic (never trusting client-submitted totals).
  * Creates `InstantOrder` (`status: AWAITING_PAYMENT`, `paymentStatus: PENDING`) and immutable `InstantOrderItem` records inside an atomic `prisma.$transaction`.
* **`updateOrderStatusAction(orderId, newStatus)`**:
  * Enforces both **Role-Gated** and **Transition-Gated** RBAC rules:
    * `KITCHEN_STAFF`: Authorized only for `CONFIRMED -> PREPARING -> READY`.
    * `DELIVERY_AGENT`: Authorized only for `READY -> OUT_FOR_DELIVERY -> DELIVERED`.
    * `ADMIN` / `SYSTEM_ADMIN`: Authorized for any transition or cancellation.
  * Inserts an immutable audit log entry into `OrderStatusHistory`.

### 4.2 Webhook Verification & Real-Time Kitchen Push (SSE)
* **Payment Webhook Endpoint (`POST /api/webhooks/payment`)**:
  * Verifies gateway cryptographic signature (`x-paystack-signature` / Stripe signature).
  * Checks `@unique paymentReference` idempotently.
  * Atomically updates `paymentStatus: PAID` and `status: CONFIRMED`.
* **Real-Time Kitchen Dispatch (Server-Sent Events — SSE):**
  * Kitchen displays connect to `GET /api/kitchen/stream` via SSE.
  * `GET /api/kitchen/stream` must validate an authenticated session with role `KITCHEN_STAFF`, `ADMIN`, or `SYSTEM_ADMIN` before establishing the SSE connection. Unauthenticated or unauthorized requests are rejected at connection time (`401/403`), not just filtered after connecting.
  * When a payment webhook transitions an order to `CONFIRMED`, the server pushes a zero-latency SSE event to instantly display the order card on the kitchen prep monitor without polling delays.

---

## 5. Verification & Testing Strategy

1. **Snapshot Immutability Verification:**
   * Automated test asserting that altering a `MenuItem.basePrice` or `ModifierOption.priceDelta` after order creation does not modify `InstantOrderItem.unitPriceSnapshot`, `modifiersSnapshotJson`, or `InstantOrder.totalAmount`.
2. **Transition-Gated RBAC Verification (`lib/auth-guard.ts`):**
   * `KITCHEN_STAFF` can transition `CONFIRMED → PREPARING → READY` but is rejected for `READY → DELIVERED`.
   * `DELIVERY_AGENT` can transition `READY → OUT_FOR_DELIVERY → DELIVERED` but not any kitchen-phase state.
   * `ADMIN` / `SYSTEM_ADMIN` may perform any transition or cancellation.
   * No role (including `ADMIN`) may manually trigger `AWAITING_PAYMENT → CONFIRMED` — this transition is reserved exclusively for the payment webhook handler.
3. **Webhook Idempotency Verification:**
   * Simulating duplicate payment webhook POST payloads with the same `paymentReference` ensuring exactly one state transition occurs (enforced via `@unique` constraint on `InstantOrder.paymentReference`).
4. **Precision Decimal Calculation Tests:**
   * Verifying zero floating-point rounding errors across multi-item orders with complex modifier price deltas using `Prisma.Decimal` arithmetic.
5. **SSE Auth Guard Verification:**
   * Confirming that unauthenticated requests to `GET /api/kitchen/stream` receive `401`, and requests with `CUSTOMER` role receive `403`, before any stream is established.
