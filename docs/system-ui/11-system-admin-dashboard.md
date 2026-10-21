# De-Foodies City Hub — Screen: System Admin Dashboard (role: SYSTEM_ADMIN)

## Brand Context (do not skip — read before generating)
This is the platform-owner/CTO-level control panel — used occasionally, not daily, by whoever runs the whole business across all branches. Clarity and control over every branch, every staff member, and every naira matter more than decoration.
- **Voice:** direct and functional — "Deactivate Branch," "Assign Role," never marketing language.
- **Color:** `#121212` dominant working background, `#D1B3FF` for primary actions and active nav, `#CCC460` for financial flags/warnings (e.g., stuck payments), standard red for deactivation/critical actions.
- **Type:** Inter throughout for tables, forms, and data displays.

---

## Screen Purpose
Platform-wide control: branches, staff, the shared menu catalog, financials, and system configuration — this is the view that oversees everything the Branch Admin dashboard shows for a single location.

## Layout — Sidebar Navigation + Main Content Area

**Sidebar sections:** Branches · Staff · Shared Catalog · Financials · Platform Config

### 1. Branches
- List/table of all branches: name, address, status (Active/Inactive), quick performance snapshot (orders today, revenue today) shown side-by-side for comparison across locations.
- Add/edit branch form; one-tap Activate/Deactivate toggle.

### 2. Staff
- Table of all users with elevated roles: name, email, assigned role (`ADMIN` / `KITCHEN_STAFF` / `DELIVERY_AGENT`), assigned branch.
- Invite new staff member (email + role + branch assignment) and edit/revoke access for existing staff.

### 3. Shared Catalog
- Master CRUD interface for `MenuItem`, `Category`, `ModifierGroup`, and `ModifierOption` — the catalog every branch draws from.
- Clear indication that edits here affect all branches unless a branch-level price/availability override exists (link back to Branch Admin's override capability).

### 4. Financials
- Platform-wide revenue view (across all branches).
- Payment reconciliation: a view filterable by `paymentStatus`, with clear flags on anything sitting in `FAILED` or unusually long in `PENDING` — this is the safety net for the "zero manual reconciliation" goal.
- Refund handling interface.

### 5. Platform Config
- Payment gateway settings (Paystack/Flutterwave keys, webhook status/health check).
- Delivery fee rules (flat rate, distance-based, per branch).
- Catering package templates (v1.5) and subscription plan templates (v2) — the reusable defaults that populate the customer-facing Catering and Meal-Prep screens.

## States
- **Branch deactivated:** clear confirmation dialog before the action completes ("This will immediately stop customer orders at this branch — continue?").
- **Payment flagged (stuck in Pending/Failed):** highlighted row with a clear "Investigate" action, not just a passive color change.
- **Catalog edit affecting multiple branches:** a brief confirmation noting how many branches will be affected before saving.

## Copy Examples
| Element | Correct copy |
|---|---|
| Sidebar items | "Branches" · "Staff" · "Shared Catalog" · "Financials" · "Platform Config" |
| Branch action | "Deactivate Branch" |
| Staff action | "Invite Staff Member" |
| Financial flag | "Investigate" |
| Deactivation confirm | "This will immediately stop customer orders at this branch — continue?" |
