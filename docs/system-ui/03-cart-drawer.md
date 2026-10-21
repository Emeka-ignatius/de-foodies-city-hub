# De-Foodies City Hub — Screen: Cart Drawer

## Brand Context (do not skip — read before generating)
This is a practical, home-style Nigerian food ordering platform — not fine dining.
- **Real dishes/units:** dishes shown exactly as ordered — soups/stews in liters, proteins in piece counts, swallow in wraps, rice in plate sizes. Never simplify this into a generic size label.
- **Voice:** plain and direct — "Go to Checkout," never "Proceed to indulge."
- **Color:** `#D1B3FF` for the primary CTA button and active elements, `#121212` grounding the line-item list for legibility, `#7A767B` for secondary text (modifier details, edit/remove links).
- **Type:** Montserrat for section header ("Your Order"), Inter for line items and prices (bold, tabular figures).

---

## Screen Purpose
A quick, editable review of everything the customer has selected before they commit to checkout. This should feel fast and reversible — easy to adjust, nothing hidden.

## Layout (slide-over from the right on desktop, bottom sheet on mobile)

**1. Header**
- Title: "Your Order" + live item count (e.g., "3 items").
- Close (X) control, top right.

**2. Line Items** (one row per configured item)
- Thumbnail photo (small, square).
- Dish name.
- Selected quantity/unit + modifiers, shown compactly underneath the name, e.g.:
  *"1.5L, no eggs, + extra plantain"*
- Line price (right-aligned, bold).
- Edit control (pencil icon — reopens the Item Detail Modal with current selections pre-filled).
- Remove control (trash icon).

**3. Order Totals**
- Subtotal.
- Delivery fee — if fulfillment type isn't chosen yet, show "Calculated at checkout" rather than a placeholder number.
- Total (bold, largest text in the totals block).

**4. Primary CTA**
- "Go to Checkout" — full-width button in `#D1B3FF`, sticky at the bottom of the drawer.

## States
- **Empty cart:** clean illustration/icon, friendly direct copy: *"Your plate is waiting! Pick a signature combo to start."* — 1-tap CTA that closes the drawer and scrolls to the Bento hero section on Home.
- **Item removed:** brief inline confirmation (e.g., a fading toast: "Removed from cart") rather than a jarring layout jump.
- **Loading (returning to a saved cart):** skeleton rows matching the line-item layout.

## Copy Examples
| Element | Correct copy |
|---|---|
| Header | "Your Order" |
| Delivery fee (unknown yet) | "Calculated at checkout" |
| Primary CTA | "Go to Checkout" |
| Empty state | "Your plate is waiting! Pick a signature combo to start" |
| Empty state CTA | "Browse the Menu" |
