# De-Foodies City Hub — Views & Auth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace hardcoded demo items and admin status toggles on the public landing page with a component-first architecture connected to our real database, implement Auth.js UI, and build a dedicated RBAC Admin/Kitchen dashboard.

**Architecture:** Component-First Server & Client separation. Server Components (`app/page.tsx`, `app/admin/page.tsx`) perform direct Prisma queries and RBAC session checks, feeding modular interactive Client Components (`Navbar`, `HeroSection`, `BentoGrid`, `KitchenLiveFeed`, `BranchStatusController`).

**Tech Stack:** Next.js 15 App Router, Auth.js v5, Prisma ORM (Neon), GSAP React, Tailwind CSS.

---

### Task 1: Component-First Navbar & Maximalist Hero Section

**Files:**
- Create: `components/layout/Navbar.tsx`
- Create: `components/home/HeroSection.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Create `components/layout/Navbar.tsx`**
Build a reusable glassmorphic navigation bar displaying brand logo, navigation links, cart badge, and auth sign-in/profile button.

- [ ] **Step 2: Create `components/home/HeroSection.tsx`**
Build a cinematic maximalist hero section with live headline and subtle GSAP entrance animation.

---

### Task 2: Real DB Catalog Integration in `app/page.tsx`

**Files:**
- Modify: `app/page.tsx`
- Create: `lib/menu-service.ts`

- [ ] **Step 1: Create `lib/menu-service.ts`**
Server utility that fetches all active `MenuItem` records with categories, modifier groups, and branch menu items from Prisma, formatting them into `BentoMenuItem[]` (with fallback seed/default items if DB table is empty).

- [ ] **Step 2: Update `app/page.tsx`**
Remove hardcoded `DEMO_MENU_ITEMS` and the admin status toggle button. Make `app/page.tsx` clean (~30 lines), rendering `<Navbar />`, `<HeroSection />`, and `<BentoGrid items={dbItems} />`.

---

### Task 3: RBAC Admin & Kitchen Staff Portal (`app/admin`)

**Files:**
- Create: `app/admin/layout.tsx`
- Create: `app/admin/page.tsx`
- Create: `components/admin/BranchStatusController.tsx`
- Create: `components/admin/KitchenLiveFeed.tsx`

- [ ] **Step 1: Create `app/admin/layout.tsx`**
Server layout that calls `auth()` and verifies the user has `SYSTEM_ADMIN`, `ADMIN`, or `KITCHEN_STAFF` role.

- [ ] **Step 2: Create `components/admin/BranchStatusController.tsx`**
Admin widget where staff can toggle location Open/Closed status (`Branch.isActive`).

- [ ] **Step 3: Create `components/admin/KitchenLiveFeed.tsx`**
Real-time SSE feed component connecting to `/api/kitchen/stream` to display incoming orders and allow fulfillment status progression.

- [ ] **Step 4: Create `app/admin/page.tsx`**
Clean admin dashboard assembling `BranchStatusController` and `KitchenLiveFeed`.
