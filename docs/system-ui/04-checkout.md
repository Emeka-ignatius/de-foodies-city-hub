# De-Foodies City Hub — Screen: Checkout

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining.
- **Voice:** plain and direct — "Place Order," "Retry Payment." Never apologetic-poetic copy on errors.
- **Color:** `#D1B3FF` for the primary "Place Order" CTA and active fulfillment-type selection, `#121212` grounding the order summary panel, `#7A767B` for labels/secondary text, error/failed states use a clear red, not a muted or decorative tone.
- **Type:** Montserrat for section headers ("Order Summary," "Fulfillment," "Payment"), Inter for line items, form fields, and prices (bold, tabular figures for all numbers).

---

## Screen Purpose
Where the customer confirms fulfillment details and pays. This must feel transparent — every fee itemized, nothing revealed for the first time at the last step — and it must handle payment failure gracefully without losing the customer's order.

## Layout (two-column on desktop: Order Summary left, Fulfillment + Payment right; single column stacked on mobile)

**1. Order Summary (left column)**
- Read-only recap of every line item: dish name, quantity/unit, modifiers, line price — same format as the Cart Drawer.
- Subtotal, taxes/fees, delivery fee, **Total** (bold, prominent).

**2. Fulfillment (right column, top)**
- Selector with three options: **Delivery / Pickup / Dine-in** (tabs or segmented control).
- Fields shown conditionally based on selection:
  - **Delivery:** address line, city/area, delivery instructions (optional).
  - **Pickup:** branch selector dropdown.
  - **Dine-in:** table number field.

**3. Payment (right column, below Fulfillment)**
- Single primary CTA: "Pay ₦XX,XXX" — routes to the payment gateway (Paystack/Flutterwave) checkout.
- No bank-transfer or manual payment option in this version — automated gateway only.
- Saved card display if returning customer has one on file (optional convenience, not required).

**4. Place Order Button**
- Full-width, prominent, sticky at the bottom on mobile.
- Disabled until all required fulfillment fields are valid.

## States (must be designed explicitly)

**Payment Failed / Recovery**
- If payment fails or is aborted on the gateway, customer returns to this same checkout view (not a dead-end page).
- Clear banner, not a vague error: *"Payment was not completed. Your items are saved — tap below to try another payment method."*
- **Zero cart loss:** every selected item and modifier remains exactly as configured.
- Prominent "Retry Payment" button.

**Form validation**
- Inline, immediate — e.g., missing delivery address highlighted directly under the field, not a generic top-of-page error banner.

**Processing**
- Brief, clear loading state on the Place Order button while the gateway session initializes — button shows a spinner and disables to prevent double-submission.

## Copy Examples
| Element | Correct copy |
|---|---|
| Section headers | "Order Summary" · "Fulfillment" · "Payment" |
| Fulfillment options | "Delivery" · "Pickup" · "Dine-in" |
| Primary CTA | "Pay ₦38,690" (real number, never "Continue") |
| Payment failed banner | "Payment was not completed. Your items are saved — tap below to try another payment method." |
| Retry button | "Retry Payment" |
