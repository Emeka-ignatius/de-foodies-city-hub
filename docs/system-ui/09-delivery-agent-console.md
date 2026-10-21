# De-Foodies City Hub — Screen: Delivery Agent Console (role: DELIVERY_AGENT)

## Brand Context (do not skip — read before generating)
This is an internal working tool for someone out on the road, likely on a phone, often one-handed. Design for speed, thumb-reach, and outdoor legibility — not marketing polish.
- **Voice:** short, action-oriented — "Mark Out for Delivery," "Mark Delivered."
- **Color:** `#121212` dominant working background for high contrast in bright outdoor light, `#D1B3FF` for primary action buttons only, `#7A767B` for secondary details (address, contact).
- **Type:** Inter throughout, large text sizes — this is used while moving, not sitting at a desk.

---

## Screen Purpose
A simple task list for whoever is delivering orders — shows exactly where to go, what to hand over, and lets them update status in one tap without navigating a complex interface.

## Layout — List View

Shows orders currently in **Ready** or **Out for Delivery** status only (matching this role's permitted transitions: Ready → Out for Delivery → Delivered). Pickup and Dine-in orders should never appear in this queue.

**Each entry shows:**
- Delivery address (primary, largest text).
- Customer name and phone number (tap-to-call icon).
- Order total — useful context if any cash/POS-on-delivery option is added later.
- Fulfillment confirmation: this is a Delivery order (icon).
- One-tap action button: "Mark Out for Delivery" (from Ready) or "Mark Delivered" (from Out for Delivery) — button label changes based on current state.
- Map/directions shortcut — deep-links to Google Maps or the device's default maps app rather than building in-app mapping.

## States
- **No active deliveries:** simple "No deliveries assigned right now" placeholder.
- **Order just marked delivered:** brief confirmation (toast/inline check animation), then the entry drops off the active list.
- **Address unclear/customer unreachable:** a visible "Report an Issue" option that flags the order for admin attention rather than leaving the agent stuck with no path forward.

## Copy Examples
| Element | Correct copy |
|---|---|
| Action button (Ready) | "Mark Out for Delivery" |
| Action button (Out for Delivery) | "Mark Delivered" |
| Empty state | "No deliveries assigned right now" |
| Issue flag | "Report an Issue" |
