# De-Foodies City Hub — Component-First Views, Real DB Catalog & RBAC Portal Spec

**Date:** 2026-07-12  
**Status:** Approved / Ready for Implementation  
**Architecture:** Component-First Next.js App Router (Server-side DB Fetching + Client Interactive Components)

---

## 1. Overview & Problem Statement

Currently, `app/page.tsx` contains hardcoded `DEMO_MENU_ITEMS` and exposes a branch status toggle (`Status: Open Now / Closed`) directly on the public customer landing page. 

To make **De-Foodies City Hub** production-ready and visually pristine without cluttered page files, we are establishing:
1. **Component-First Public Customer Flow (`app/page.tsx`)**:
   - Page acts purely as a Server Component orchestrator that fetches live `MenuItem`, `Category`, `ModifierGroup`, and `BranchMenuItem` records from our authoritative Prisma database.
   - Renders modular, isolated components (`Navbar`, `HeroSection`, `BentoGrid`, `OrderCustomizerModal`).
2. **Auth.js UI & Session Management**:
   - Clean authentication modal (`AuthModal.tsx`) supporting sign-in and guest state.
   - User profile dropdown showing role badge (`CUSTOMER`, `KITCHEN_STAFF`, `ADMIN`, `SYSTEM_ADMIN`).
3. **Dedicated Admin & Kitchen Portal (`app/admin/*`)**:
   - Protected route verifying role access via `auth()`.
   - **Branch Control Bar (`BranchStatusController.tsx`)**: Authorized admins/staff toggle branch open/closed state (`Branch.isActive`).
   - **Real-Time Kitchen Feed (`KitchenLiveFeed.tsx`)**: Connects to `/api/kitchen/stream` (SSE) to display live orders, line items, and fulfillment stage progression (`CONFIRMED -> PREPARING -> READY -> OUT_FOR_DELIVERY`).

---

## 2. Component-First Architecture Breakdown

### 2.1 Public Customer Directory Structure
```
app/page.tsx                              # Server Component: Fetches DB catalog & renders layout
components/
  layout/
    Navbar.tsx                            # Glassmorphic navbar with Auth button & Cart badge
    Footer.tsx                            # Clean maximalist footer
  home/
    HeroSection.tsx                       # Cinematic maximalist hero banner
  bento/
    BentoGrid.tsx                         # Client interactive grid with category tabs
    BentoCard.tsx                         # WCAG AA accessible item card
  order/
    ComboCustomizerModal.tsx              # Modal to select modifiers & submit instant order
```

### 2.2 Admin & Kitchen Staff Directory Structure
```
app/admin/
  layout.tsx                              # Server RBAC Guard (Redirects unauthorized users)
  page.tsx                                # Admin/Kitchen Dashboard Overview
components/
  admin/
    BranchStatusController.tsx            # Admin widget to toggle Branch Open/Closed state
    KitchenLiveFeed.tsx                   # SSE Real-Time Order Stream & status progression
    CatalogToggleCard.tsx                 # Quick item availability toggle
```

---

## 3. Data Fetching Strategy (Server-Side Catalog Query)

Instead of static demo arrays, `app/page.tsx` executes an optimized server-side Prisma query:

```ts
// Example server query in app/page.tsx
const items = await db.menuItem.findMany({
  where: { isAvailable: true },
  include: {
    category: true,
    modifierGroups: {
      include: { options: true }
    },
    branchItems: {
      where: { branchId: defaultBranchId }
    }
  }
});
```
*Note:* If the database has 0 items seeded initially, a fallback seed or clean empty UI state is rendered.

---

## 4. Acceptance Criteria

1. **No Hardcoded Demo Catalog in Public Page**: `app/page.tsx` fetches directly from `db.menuItem.findMany`.
2. **No Admin Controls on Customer View**: The branch open/close toggle is moved strictly to `/admin` (`BranchStatusController.tsx`).
3. **Clutter-Free Pages**: Every page file is under ~50 lines, delegating presentation and interactivity to dedicated components.
4. **WCAG AA Compliance**: High contrast badges and clear keyboard/screen-reader accessibility across modals and buttons.
