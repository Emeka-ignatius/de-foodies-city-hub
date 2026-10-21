# De-Foodies City Hub — Screen: Order Tracking / Confirmation

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining.
- **Voice:** plain and direct — "Order Confirmed," never "Your culinary journey has begun."
- **Color:** `#D1B3FF` for active status steps and highlights, `#121212` grounding the receipt panel, `#CCC460` for time-remaining/estimate badges, `#7A767B` for completed/inactive steps.
- **Type:** Montserrat for the confirmation headline and order number, Inter for the itemized receipt and status labels (bold, tabular figures for prices and times).

---

## Screen Purpose
Reassures the customer their order is being handled, shows real-time progress, and provides an accurate receipt. This is also where trust is built or lost — the receipt shown here must reflect exactly what was paid (from the immutable order-line snapshot), unaffected by any menu price changes made after the order.

## Layout

**1. Confirmation Header**
- "Order Confirmed — we're on it!"
- Order number, prominent and easy to reference (e.g., in a support call).

**2. Status Tracker** (linear, horizontal on desktop / vertical on mobile)
Steps shown depend on the order's fulfillment type:
- **Delivery:** Confirmed → Preparing → Ready → Out for Delivery → Delivered.
- **Pickup:** Confirmed → Preparing → Ready for Pickup → Picked Up.
- **Dine-in:** Confirmed → Preparing → Ready.
- Active step highlighted in `#D1B3FF`; completed steps checked off; future steps in neutral gray.
- Estimated time shown against the step currently active (e.g., "Ready in ~15 mins," calculated from `prepTimeMinutes`).
- Updates live as kitchen/delivery staff change status — no manual refresh needed.

**3. Itemized Receipt**
- Dish name, quantity/unit, modifiers, and price exactly as paid — pulled from the frozen order snapshot, not the live menu.
- Subtotal, fees, total — matching what was charged at checkout.

**4. Support Link**
- Simple "Need help with this order?" link/button — routes to contact or chat, not buried in a footer.

## States
- **Status just updated:** brief visual pulse/highlight on the tracker when a new status arrives, so the update is noticeable without being distracting.
- **Order cancelled:** tracker replaced with a clear, plain explanation of why (if known) and next steps (refund status, contact support).
- **Delayed order:** if elapsed time exceeds the original estimate, show a plain update rather than letting the estimate silently expire — e.g., "Running a little behind — new estimate: 20 mins."

## Copy Examples
| Element | Correct copy |
|---|---|
| Header | "Order Confirmed — we're on it!" |
| Status step (active) | "Preparing" |
| Time estimate | "Ready in ~15 mins" |
| Delay update | "Running a little behind — new estimate: 20 mins" |
| Support link | "Need help with this order?" |
