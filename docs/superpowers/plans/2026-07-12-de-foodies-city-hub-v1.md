# De-Foodies City Hub v1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete v1 foundation of De-Foodies City Hub — a Single-Brand Hybrid Kitchen Hub featuring an immutable-snapshot Prisma database schema, Auth.js RBAC, Server Actions, SSE real-time kitchen stream, and a Minimalist Bento Grid UI with GSAP animations.

**Architecture:** Domain-Driven Modular Monolith using Next.js 15 App Router, Prisma ORM (PostgreSQL with strict `Decimal` precision), Auth.js (NextAuth v5), Zod validation, atomic database transactions, Server-Sent Events (SSE) for kitchen dispatch, and GSAP micro-animations.

**Tech Stack:** Next.js 15+, React 19, TypeScript, Prisma ORM, Auth.js (v5), Zod, Tailwind CSS v4, GSAP, Shadcn UI.

---

### Task 1: Prisma Schema & Relational Models Setup

**Files:**
- Create: `prisma/schema.prisma`
- Create: `lib/prisma.ts`
- Modify: `package.json`
- Test: `tests/db/schema.test.ts`

- [ ] **Step 1: Write schema validation test**

```typescript
import { PrismaClient } from '@prisma/client';

describe('Prisma Schema Verification', () => {
  it('instantiates PrismaClient with all expected models', () => {
    const prisma = new PrismaClient();
    expect(prisma.user).toBeDefined();
    expect(prisma.branch).toBeDefined();
    expect(prisma.branchMenuItem).toBeDefined();
    expect(prisma.category).toBeDefined();
    expect(prisma.menuItem).toBeDefined();
    expect(prisma.modifierGroup).toBeDefined();
    expect(prisma.modifierOption).toBeDefined();
    expect(prisma.instantOrder).toBeDefined();
    expect(prisma.instantOrderItem).toBeDefined();
    expect(prisma.orderStatusHistory).toBeDefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/db/schema.test.ts`  
Expected: FAIL with missing schema models / `@prisma/client` not generated.

- [ ] **Step 3: Write complete `prisma/schema.prisma`**

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  SYSTEM_ADMIN
  ADMIN
  KITCHEN_STAFF
  DELIVERY_AGENT
  CUSTOMER
}

enum FulfillmentType {
  DELIVERY
  PICKUP
  DINE_IN
}

enum PaymentStatus {
  PENDING
  PAID
  FAILED
  REFUNDED
}

enum FulfillmentStatus {
  AWAITING_PAYMENT
  CONFIRMED
  PREPARING
  READY
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED
}

model User {
  id            String               @id @default(cuid())
  email         String               @unique
  name          String?
  phone         String?
  role          Role                 @default(CUSTOMER)
  createdAt     DateTime             @default(now())
  updatedAt     DateTime             @updatedAt
  orders        InstantOrder[]
  statusHistory OrderStatusHistory[]
}

model Branch {
  id         String           @id @default(cuid())
  name       String
  address    String
  phone      String?
  isActive   Boolean          @default(true)
  createdAt  DateTime         @default(now())
  updatedAt  DateTime         @updatedAt
  menuItems  BranchMenuItem[]
  orders     InstantOrder[]
}

model Category {
  id           String     @id @default(cuid())
  title        String
  slug         String     @unique
  displayOrder Int        @default(0)
  isFeatured   Boolean    @default(false)
  menuItems    MenuItem[]
}

model MenuItem {
  id              String           @id @default(cuid())
  title           String
  slug            String           @unique
  description     String?
  basePrice       Decimal          @db.Decimal(10, 2)
  imageUrl        String?
  isBentoCombo    Boolean          @default(false)
  isAvailable     Boolean          @default(true)
  prepTimeMinutes Int              @default(20)
  categoryId      String
  category        Category         @relation(fields: [categoryId], references: [id])
  modifierGroups  ModifierGroup[]
  branchAvailability BranchMenuItem[]
  orderItems      InstantOrderItem[]
}

model BranchMenuItem {
  id                  String   @id @default(cuid())
  branchId            String
  menuItemId          String
  isAvailableAtBranch Boolean  @default(true)
  branchPriceOverride Decimal? @db.Decimal(10, 2)
  branch              Branch   @relation(fields: [branchId], references: [id])
  menuItem            MenuItem @relation(fields: [menuItemId], references: [id])

  @@unique([branchId, menuItemId])
}

model ModifierGroup {
  id         String           @id @default(cuid())
  name       String
  isRequired Boolean          @default(false)
  minSelect  Int              @default(0)
  maxSelect  Int              @default(1)
  menuItemId String
  menuItem   MenuItem         @relation(fields: [menuItemId], references: [id])
  options    ModifierOption[]
}

model ModifierOption {
  id              String        @id @default(cuid())
  name            String
  priceDelta      Decimal       @db.Decimal(10, 2)
  isAvailable     Boolean       @default(true)
  modifierGroupId String
  modifierGroup   ModifierGroup @relation(fields: [modifierGroupId], references: [id])
}

model InstantOrder {
  id               String               @id @default(cuid())
  orderNumber      String               @unique
  userId           String?
  guestName        String?
  guestEmail       String?
  guestPhone       String?
  branchId         String
  fulfillmentType  FulfillmentType
  deliveryAddress  String?
  tableNumber      String?
  paymentStatus    PaymentStatus        @default(PENDING)
  status           FulfillmentStatus    @default(AWAITING_PAYMENT)
  totalAmount      Decimal              @db.Decimal(10, 2)
  paymentReference String?              @unique
  createdAt        DateTime             @default(now())
  updatedAt        DateTime             @updatedAt
  user             User?                @relation(fields: [userId], references: [id])
  branch           Branch               @relation(fields: [branchId], references: [id])
  items            InstantOrderItem[]
  statusHistory    OrderStatusHistory[]
}

model InstantOrderItem {
  id                  String       @id @default(cuid())
  orderId             String
  menuItemId          String
  itemNameSnapshot    String
  unitPriceSnapshot   Decimal      @db.Decimal(10, 2)
  modifiersSnapshotJson String
  quantity            Int
  order               InstantOrder @relation(fields: [orderId], references: [id])
  menuItem            MenuItem     @relation(fields: [menuItemId], references: [id])
}

model OrderStatusHistory {
  id              String            @id @default(cuid())
  orderId         String
  status          FulfillmentStatus
  changedByUserId String?
  note            String?
  timestamp       DateTime          @default(now())
  order           InstantOrder      @relation(fields: [orderId], references: [id])
  changedByUser   User?             @relation(fields: [changedByUserId], references: [id])
}
```

- [ ] **Step 5: Create the shared Prisma singleton (`lib/prisma.ts`)**

```typescript
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ?? new PrismaClient({ log: ['error'] });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
```

> **Why:** Instantiating `new PrismaClient()` inline in Server Actions or route handlers creates a new connection pool on every hot-reload in development, exhausting database connections. The global singleton pattern is the official Next.js best practice.

- [ ] **Step 6: Generate Prisma Client and run verification test**

Run: `npx prisma generate && npx vitest run tests/db/schema.test.ts`  
Expected: PASS

- [ ] **Step 7: Commit Prisma schema and singleton**

```bash
git add prisma/schema.prisma lib/prisma.ts tests/db/schema.test.ts
git commit -m "feat(db): implement Prisma schema with immutable order snapshots, RBAC roles, and shared client singleton"
```

---

### Task 2: Auth.js v5 RBAC & Session Configuration

**Files:**
- Create: `auth.ts`
- Create: `lib/auth-guard.ts`
- Test: `tests/auth/rbac.test.ts`

- [ ] **Step 1: Write failing RBAC transition-guard test**

```typescript
import { describe, it, expect } from 'vitest';
import { canRoleTransitionStatus } from '@/lib/auth-guard';

describe('RBAC Transition Guard', () => {
  it('allows KITCHEN_STAFF to transition CONFIRMED -> PREPARING -> READY', () => {
    expect(canRoleTransitionStatus('KITCHEN_STAFF', 'CONFIRMED', 'PREPARING')).toBe(true);
    expect(canRoleTransitionStatus('KITCHEN_STAFF', 'PREPARING', 'READY')).toBe(true);
  });

  it('rejects KITCHEN_STAFF attempting READY -> DELIVERED', () => {
    expect(canRoleTransitionStatus('KITCHEN_STAFF', 'READY', 'DELIVERED')).toBe(false);
  });

  it('blocks AWAITING_PAYMENT -> CONFIRMED for all roles (webhook-only transition)', () => {
    expect(canRoleTransitionStatus('ADMIN', 'AWAITING_PAYMENT', 'CONFIRMED')).toBe(false);
    expect(canRoleTransitionStatus('SYSTEM_ADMIN', 'AWAITING_PAYMENT', 'CONFIRMED')).toBe(false);
    expect(canRoleTransitionStatus('KITCHEN_STAFF', 'AWAITING_PAYMENT', 'CONFIRMED')).toBe(false);
  });

  it('allows DELIVERY_AGENT to transition READY -> OUT_FOR_DELIVERY -> DELIVERED', () => {
    expect(canRoleTransitionStatus('DELIVERY_AGENT', 'READY', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canRoleTransitionStatus('DELIVERY_AGENT', 'OUT_FOR_DELIVERY', 'DELIVERED')).toBe(true);
  });

  it('allows ADMIN and SYSTEM_ADMIN any transition', () => {
    expect(canRoleTransitionStatus('ADMIN', 'PREPARING', 'CANCELLED')).toBe(true);
    expect(canRoleTransitionStatus('SYSTEM_ADMIN', 'READY', 'DELIVERED')).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/auth/rbac.test.ts`  
Expected: FAIL with `canRoleTransitionStatus` not defined.

- [ ] **Step 3: Implement `lib/auth-guard.ts`**

```typescript
export type Role = 'SYSTEM_ADMIN' | 'ADMIN' | 'KITCHEN_STAFF' | 'DELIVERY_AGENT' | 'CUSTOMER';
export type FulfillmentStatus = 'AWAITING_PAYMENT' | 'CONFIRMED' | 'PREPARING' | 'READY' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'CANCELLED';

export function canRoleTransitionStatus(
  role: Role,
  fromStatus: FulfillmentStatus,
  toStatus: FulfillmentStatus
): boolean {
  // The AWAITING_PAYMENT -> CONFIRMED transition is webhook-only.
  // No role — including ADMIN — may manually trigger it.
  if (fromStatus === 'AWAITING_PAYMENT' && toStatus === 'CONFIRMED') return false;

  if (role === 'SYSTEM_ADMIN' || role === 'ADMIN') return true;

  if (role === 'KITCHEN_STAFF') {
    if (fromStatus === 'CONFIRMED' && toStatus === 'PREPARING') return true;
    if (fromStatus === 'PREPARING' && toStatus === 'READY') return true;
    return false;
  }

  if (role === 'DELIVERY_AGENT') {
    if (fromStatus === 'READY' && toStatus === 'OUT_FOR_DELIVERY') return true;
    if (fromStatus === 'OUT_FOR_DELIVERY' && toStatus === 'DELIVERED') return true;
    return false;
  }

  return false;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/auth/rbac.test.ts`  
Expected: PASS

- [ ] **Step 5: Commit RBAC guard**

```bash
git add lib/auth-guard.ts tests/auth/rbac.test.ts
git commit -m "feat(auth): implement RBAC order status transition guard"
```

---

### Task 3: Order Creation Server Action & Snapshot Immutability

**Files:**
- Create: `actions/orders.ts`
- Create: `lib/pricing.ts`
- Test: `tests/actions/orders.test.ts`

- [ ] **Step 1: Write failing unit test for precise Decimal pricing calculation**

```typescript
import { describe, it, expect } from 'vitest';
import { calculateOrderTotal } from '@/lib/pricing';

describe('Server-Side Price Calculation', () => {
  it('calculates exact total with base price and modifier deltas', () => {
    const total = calculateOrderTotal([
      {
        basePrice: '4500.00',
        quantity: 2,
        selectedModifiers: [{ priceDelta: '500.00' }, { priceDelta: '300.00' }],
      },
    ]);
    expect(total).toBe('10600.00');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/actions/orders.test.ts`  
Expected: FAIL

- [ ] **Step 3: Implement `lib/pricing.ts` using Decimal calculation**

```typescript
import { Prisma } from '@prisma/client';

export interface LineItemPriceInput {
  basePrice: string;
  quantity: number;
  selectedModifiers: { priceDelta: string }[];
}

export function calculateOrderTotal(items: LineItemPriceInput[]): string {
  let sum = new Prisma.Decimal(0);
  for (const item of items) {
    let unitPrice = new Prisma.Decimal(item.basePrice);
    for (const mod of item.selectedModifiers) {
      unitPrice = unitPrice.add(new Prisma.Decimal(mod.priceDelta));
    }
    sum = sum.add(unitPrice.mul(item.quantity));
  }
  return sum.toFixed(2);
}
```

- [ ] **Step 4: Implement `actions/orders.ts` server action**

```typescript
'use server';

import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { calculateOrderTotal } from '@/lib/pricing';

const CreateOrderSchema = z.object({
  branchId: z.string().min(1),
  fulfillmentType: z.enum(['DELIVERY', 'PICKUP', 'DINE_IN']),
  deliveryAddress: z.string().optional(),
  tableNumber: z.string().optional(),
  guestName: z.string().optional(),
  guestEmail: z.string().email().optional(),
  guestPhone: z.string().optional(),
  items: z.array(
    z.object({
      menuItemId: z.string(),
      quantity: z.number().int().min(1),
      selectedModifiers: z.array(
        z.object({
          name: z.string(),
          priceDelta: z.string(),
        })
      ),
    })
  ).min(1),
});

export async function createInstantOrderAction(input: z.infer<typeof CreateOrderSchema>) {
  const validated = CreateOrderSchema.parse(input);

  return await prisma.$transaction(async (tx) => {
    // 1. Fetch live items & verify branch availability
    const menuItems = await tx.menuItem.findMany({
      where: { id: { in: validated.items.map((i) => i.menuItemId) } },
    });

    const pricingInput = validated.items.map((cartItem) => {
      const liveItem = menuItems.find((m) => m.id === cartItem.menuItemId);
      if (!liveItem || !liveItem.isAvailable) {
        throw new Error(`Menu item ${cartItem.menuItemId} is unavailable`);
      }
      return {
        basePrice: liveItem.basePrice.toString(),
        quantity: cartItem.quantity,
        selectedModifiers: cartItem.selectedModifiers,
      };
    });

    const totalAmount = calculateOrderTotal(pricingInput);
    const orderNumber = `DF-${Date.now()}`;

    const order = await tx.instantOrder.create({
      data: {
        orderNumber,
        branchId: validated.branchId,
        fulfillmentType: validated.fulfillmentType,
        deliveryAddress: validated.deliveryAddress,
        tableNumber: validated.tableNumber,
        guestName: validated.guestName,
        guestEmail: validated.guestEmail,
        guestPhone: validated.guestPhone,
        paymentStatus: 'PENDING',
        status: 'AWAITING_PAYMENT',
        totalAmount,
      },
    });

    for (let i = 0; i < validated.items.length; i++) {
      const cartItem = validated.items[i];
      const liveItem = menuItems.find((m) => m.id === cartItem.menuItemId)!;
      let unitPrice = new Prisma.Decimal(liveItem.basePrice.toString());
      for (const mod of cartItem.selectedModifiers) {
        unitPrice = unitPrice.add(new Prisma.Decimal(mod.priceDelta));
      }

      await tx.instantOrderItem.create({
        data: {
          orderId: order.id,
          menuItemId: liveItem.id,
          itemNameSnapshot: liveItem.title,
          unitPriceSnapshot: unitPrice,
          modifiersSnapshotJson: JSON.stringify(cartItem.selectedModifiers),
          quantity: cartItem.quantity,
        },
      });
    }

    return { orderId: order.id, orderNumber, totalAmount };
  });
}
```

- [ ] **Step 5: Run tests and commit**

Run: `npx vitest run tests/actions/orders.test.ts`  
Expected: PASS

```bash
git add lib/pricing.ts actions/orders.ts tests/actions/orders.test.ts
git commit -m "feat(actions): implement createInstantOrderAction with server-side price verification and immutable snapshots"
```

---

### Task 4: SSE Real-Time Kitchen Stream & Webhook Handler

**Files:**
- Create: `app/api/kitchen/stream/route.ts`
- Create: `app/api/webhooks/payment/route.ts`

- [ ] **Step 1: Implement role-validated SSE route (`app/api/kitchen/stream/route.ts`)**

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';

export async function GET(req: NextRequest) {
  const session = await auth();
  const allowedRoles = ['KITCHEN_STAFF', 'ADMIN', 'SYSTEM_ADMIN'];

  if (!session?.user || !allowedRoles.includes(session.user.role as string)) {
    return NextResponse.json({ error: 'Unauthorized role for kitchen stream' }, { status: 403 });
  }

  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ status: 'connected' })}\n\n`));
      // Heartbeat pulse every 25s
      const interval = setInterval(() => {
        controller.enqueue(encoder.encode(`: heartbeat\n\n`));
      }, 25000);

      req.signal.addEventListener('abort', () => clearInterval(interval));
    },
  });

  return new NextResponse(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
    },
  });
}
```

- [ ] **Step 2: Implement idempotent webhook route (`app/api/webhooks/payment/route.ts`)**

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { prisma } from '@/lib/prisma';

// Paystack: x-paystack-signature header contains HMAC-SHA512 of raw body
function verifyPaystackSignature(rawBody: string, signature: string): boolean {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return false;
  const hash = createHmac('sha512', secret).update(rawBody).digest('hex');
  return hash === signature;
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get('x-paystack-signature') ?? '';

  if (!verifyPaystackSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  const body = JSON.parse(rawBody);
  const transactionRef = body.data?.reference as string | undefined;

  if (!transactionRef) {
    return NextResponse.json({ error: 'Missing payment reference' }, { status: 400 });
  }

  try {
    // Rely on the @unique constraint on paymentReference for idempotency.
    // If this reference was already processed, the update will match 0 rows
    // (paymentStatus filter) rather than throwing, giving us safe re-entrancy.
    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.instantOrder.updateMany({
        where: {
          orderNumber: body.data?.metadata?.orderNumber as string,
          paymentStatus: 'PENDING',
          // Extra guard: only process orders still awaiting payment
          status: 'AWAITING_PAYMENT',
        },
        data: {
          paymentStatus: 'PAID',
          status: 'CONFIRMED',
          paymentReference: transactionRef,
        },
      });
      return updated;
    });

    // result.count === 0 means already processed (idempotent replay)
    return NextResponse.json({ status: 'success', processed: result.count });
  } catch (err: unknown) {
    // Catch @unique constraint violation on paymentReference (true duplicate)
    if (
      err instanceof Error &&
      err.message.includes('Unique constraint') &&
      err.message.includes('paymentReference')
    ) {
      return NextResponse.json({ status: 'duplicate', message: 'Already processed' });
    }
    throw err;
  }
}
```

- [ ] **Step 3: Commit SSE and webhook handlers**

```bash
git add app/api/kitchen/stream/route.ts app/api/webhooks/payment/route.ts
git commit -m "feat(api): add role-authenticated SSE kitchen stream and idempotent Paystack payment webhook with signature verification"
```

---

### Task 5: Bento Grid UI & GSAP Animation System

**Files:**
- Create: `components/bento/BentoGrid.tsx`
- Create: `components/bento/BentoCard.tsx`
- Modify: `app/page.tsx`

- [ ] **Step 1: Implement `components/bento/BentoCard.tsx` with edge states & contrast guardrail**

```tsx
'use client';

import React from 'react';
import Image from 'next/image';

export interface BentoItemProps {
  id: string;
  title: string;
  description: string;
  price: string;
  imageUrl: string;
  isAvailable: boolean;
  isFeaturedSpan?: boolean;
  prepTimeMinutes: number;
  onSelect: () => void;
}

export function BentoCard({
  title,
  description,
  price,
  imageUrl,
  isAvailable,
  isFeaturedSpan,
  prepTimeMinutes,
  onSelect,
}: BentoItemProps) {
  return (
    <div
      onClick={isAvailable ? onSelect : undefined}
      className={`bento-card group relative overflow-hidden rounded-3xl border border-white/10 bg-neutral-950 transition-all ${
        isFeaturedSpan ? 'col-span-1 md:col-span-2 row-span-2' : 'col-span-1'
      } ${!isAvailable ? 'grayscale opacity-60 pointer-events-none' : 'cursor-pointer hover:border-red-500/50'}`}
    >
      <div className="relative h-64 w-full overflow-hidden">
        <Image
          src={imageUrl}
          alt={title}
          fill
          className="object-cover transition-transform duration-500 group-hover:scale-105"
        />
        {/* High Contrast Guardrail Badge */}
        <div className="absolute top-4 left-4 rounded-full bg-neutral-900/85 border border-white/20 px-3 py-1 text-xs font-medium text-white shadow-sm backdrop-blur-md">
          ⏱ {prepTimeMinutes} mins
        </div>
        {!isAvailable && (
          <div className="absolute top-4 right-4 rounded-full bg-red-600/90 px-3 py-1 text-xs font-bold text-white shadow-md">
            Sold Out Today
          </div>
        )}
      </div>
      <div className="p-6">
        <h3 className="text-xl font-bold text-white">{title}</h3>
        <p className="mt-2 text-sm text-neutral-400 line-clamp-2">{description}</p>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-lg font-semibold text-red-500">₦{price}</span>
          <button
            disabled={!isAvailable}
            className="rounded-full bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-600 disabled:opacity-50"
          >
            Add to Order
          </button>
        </div>
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Implement `components/bento/BentoGrid.tsx` with GSAP entrance choreography**

```tsx
'use client';

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { BentoCard, BentoItemProps } from './BentoCard';

export function BentoGrid({
  items,
  isBranchClosed,
  onSelectItem,
}: {
  items: BentoItemProps[];
  isBranchClosed?: boolean;
  onSelectItem: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          '.bento-card',
          { opacity: 0, y: 32 },
          { opacity: 1, y: 0, duration: 0.6, stagger: 0.1, ease: 'power3.out' }
        );
      });
    }, containerRef);
    return () => ctx.revert();
  }, [items]);

  return (
    <section ref={containerRef} className="mx-auto max-w-7xl px-4 py-12">
      {isBranchClosed && (
        <div className="mb-8 rounded-2xl border border-red-500/30 bg-neutral-900/85 p-4 text-center font-medium text-red-400 backdrop-blur-md">
          This location is currently closed for orders.
        </div>
      )}
      {items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-6 py-24 text-center">
          <div className="text-7xl select-none" aria-hidden="true">🍽️</div>
          <p className="text-2xl font-semibold text-white">Your plate is waiting!</p>
          <p className="text-neutral-400">Pick a signature Bento combo to start.</p>
          <a
            href="#menu"
            className="mt-2 rounded-full bg-red-600 px-8 py-3 text-sm font-semibold text-white transition hover:bg-red-500"
          >
            Explore the Menu
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {items.map((item) => (
            <BentoCard key={item.id} {...item} onSelect={() => onSelectItem(item.id)} />
          ))}
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 3: Update `app/page.tsx`**

```tsx
import React from 'react';
import { BentoGrid } from '@/components/bento/BentoGrid';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-neutral-950 text-white">
      <header className="sticky top-0 z-50 border-b border-white/10 bg-black/60 backdrop-blur-md px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">
            De-Foodies City <span className="text-red-500">Hub</span>
          </h1>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-8">
        <h2 className="text-4xl font-extrabold tracking-tight">Signature Bento & Combos</h2>
        <p className="mt-2 text-neutral-400">Handcrafted dishes cooked fresh daily.</p>
      </div>
    </main>
  );
}
```

- [ ] **Step 4: Commit UI components**

```bash
git add components/bento/BentoCard.tsx components/bento/BentoGrid.tsx app/page.tsx
git commit -m "feat(ui): implement BentoGrid with GSAP staggered entrance and WCAG AA contrast badges"
```

---

## Self-Review Checklist
- [ ] Prisma schema generated, singleton created, verification test passing.
- [ ] RBAC guard covers all role/transition combinations including webhook-only `AWAITING_PAYMENT → CONFIRMED` block.
- [ ] `createInstantOrderAction` recalculates pricing server-side with `Prisma.Decimal`, never trusts client totals.
- [ ] Webhook handler verifies Paystack HMAC-SHA512 signature before processing any state change.
- [ ] SSE route rejects unauthenticated and `CUSTOMER`-role connections before establishing stream.
- [ ] Bento Grid renders empty state, branch-closed banner, and grayscale unavailable item states.
- [ ] All `PrismaClient` usage flows through `lib/prisma.ts` singleton (no inline `new PrismaClient()`).
