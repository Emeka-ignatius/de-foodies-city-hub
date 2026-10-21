# De-Foodies City Hub — Screen: Branch Admin Dashboard (role: ADMIN)

## Brand Context (do not skip — read before generating)
This is an internal operational tool for someone managing day-to-day activity at a single branch — clarity and control matter far more than visual flourish here.
- **Voice:** direct, functional — "Mark Sold Out," "Cancel Order," never decorative.
- **Color:** `#121212` dominant working background for dense data tables, `#D1B3FF` for primary actions and active nav items, `#CCC460` for warning/attention states (e.g., orders sitting unusually long), standard red for cancel/decline actions.
- **Type:** Inter throughout for tables, labels, and data — legibility and scanability over personality.

---

## Screen Purpose
Gives a single branch's admin full day-to-day operational control: what's on the menu today, what's happening with live orders, incoming catering requests, and how the branch is performing.

## Layout — Sidebar Navigation + Main Content Area

**Sidebar sections:** Menu & Pricing · Orders · Catering Inbox · Analytics

### 1. Menu & Pricing
- Table view of every `MenuItem` available at this branch (via `BranchMenuItem`):
  - Columns: Dish name, Category, Base price, Branch price override (editable inline), Availability toggle.
- One-tap "Mark Sold Out Today" toggle per item — this should be fast enough to use during a busy shift, no multi-step form.

### 2. Orders
- Live table/list of all orders at this branch across every status (Confirmed / Preparing / Ready / Out for Delivery / Delivered / Cancelled).
- Filter by status and fulfillment type.
- Admin-level override: this role can move an order to any status or cancel it (unlike Kitchen Staff/Delivery Agent, who are limited to their pipeline stage).

### 3. Catering Inbox (v1.5)
- List of incoming quote requests: customer name, event type, guest count, event date, current status (New / Quoted / Confirmed / Declined).
- Click into a request to respond with a quote.

### 4. Analytics
- Simple cards/charts: Orders Today, Revenue Today, Top-Selling Dishes, Average Prep Time vs. Estimate (drawing on the `OrderStatusHistory` audit trail).

## States
- **Item marked sold out:** immediate reflection across the customer-facing menu (no delay, no separate "publish" step).
- **Order flagged as running long:** visual warning in the Orders table for anything exceeding its prep-time estimate.
- **Empty catering inbox:** simple "No pending requests" placeholder.

## Copy Examples
| Element | Correct copy |
|---|---|
| Sidebar items | "Menu & Pricing" · "Orders" · "Catering Inbox" · "Analytics" |
| Availability toggle | "Mark Sold Out Today" |
| Order override action | "Cancel Order" |
| Analytics card labels | "Orders Today" · "Revenue Today" · "Top-Selling Dishes" |
