# De-Foodies City Hub — Screen: Kitchen Staff Console (role: KITCHEN_STAFF)

## Brand Context (do not skip — read before generating)
This is an internal working tool used mid-shift on a shared tablet in a real kitchen — design for speed and legibility, not marketing polish. Fine-dining photography and decorative styling have no place here.
- **Voice:** short, imperative, unambiguous — this screen tells staff exactly what to prepare.
- **Color:** `#121212` as the dominant working background (high contrast for a busy kitchen environment), `#D1B3FF` used only for primary action buttons and the active-order highlight, `#CCC460` for time-warning states (order running long).
- **Type:** Inter throughout — bold, large, no decorative headline face needed here. Legibility over personality.

---

## Screen Purpose
A fast, glanceable order queue kitchen staff use to know exactly what to prepare and when. Every order card must be unambiguous — "Egusi Soup 1.5L, no eggs" needs to read clearly under time pressure, not be interpreted.

## Layout — Kanban Board

**Three columns matching this role's permitted transitions only:**
- **Confirmed** (new orders, just paid)
- **Preparing** (actively being cooked)
- **Ready** (done, waiting for pickup/delivery handoff)

*(This role cannot move an order to Out for Delivery or Delivered — those belong to Delivery Agent. The UI should not offer those actions here.)*

**Each order card shows:**
- Order number.
- Fulfillment type icon (delivery / pickup / dine-in) — staff need to know if this is a rider pickup or a walk-in.
- Itemized prep list: dish name + exact quantity/unit + modifiers, formatted for scanning:
  - "Egusi Soup — 1.5L — no eggs"
  - "Chicken Wings — 6 pcs"
  - "Amala — 2 wraps"
- Elapsed time since the order was confirmed, with color shifting (neutral → `#CCC460` warning) as it approaches or exceeds the dish's `prepTimeMinutes` estimate.

**One-tap action:** move a card to the next column (Confirmed → Preparing, Preparing → Ready). Large touch target, confirmed with a brief visual response (card slides/fades into the next column).

## Real-Time Behavior
- New orders arrive via a live push (no polling delay) the instant payment is confirmed.
- A clear visual and/or audio cue signals a new arrival in the Confirmed column — this should feel immediate, since the whole point of the underlying system is zero-latency kitchen dispatch.

## States
- **Order running long:** card border/timer shifts to warning color once elapsed time passes the prep estimate.
- **Empty column:** simple "No orders in this stage" placeholder — not a jarring blank space.
- **Connection lost (SSE drop):** small, clear indicator (e.g., "Reconnecting…") rather than silently going stale with no orders appearing.

## Copy Examples
| Element | Correct copy |
|---|---|
| Column headers | "Confirmed" · "Preparing" · "Ready" |
| Prep line format | "Egusi Soup — 1.5L — no eggs" |
| Action button | "Move to Preparing" / "Mark Ready" |
| Connection indicator | "Reconnecting…" |
