import type { BentoMenuItem } from "@/components/bento/BentoCard";

// ─── Cart ──────────────────────────────────────────────────────

export interface ISelectedModifier {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  /** Price delta in Naira (not kobo) — consistent with basePrice */
  priceDelta: number;
}

export interface ICartItem {
  /** Unique cart line key — itemId + sorted modifier option IDs */
  cartLineId: string;
  menuItemId: string;
  title: string;
  imageUrl: string | null;
  unit: string | null;
  /** Base price in Naira */
  basePrice: number;
  selectedModifiers: ISelectedModifier[];
  /** base + all modifier deltas */
  lineUnitPrice: number;
  quantity: number;
  /** lineUnitPrice × quantity */
  lineTotal: number;
  /** Can go stale if item sells out mid-session */
  isAvailable: boolean;
  /** Takeaway pack per portion (constants/pricing.ts dishPack). Null/missing = loose, shares the order's one pack. */
  pack?: number | null;
}

export interface ICartState {
  items: ICartItem[];
  /** Cart drawer visibility */
  isOpen: boolean;
}

// ─── Modifiers ────────────────────────────────────────────────

export interface IModifierOption {
  id: string;
  name: string;
  /** Stored as string to match Prisma Decimal serialisation; parse before arithmetic */
  priceDelta: string;
}

export interface IModifierGroup {
  id: string;
  name: string;
  isRequired: boolean;
  options: IModifierOption[];
}

// ─── Component Props ──────────────────────────────────────────

export interface ItemDetailModalProps {
  item: BentoMenuItem | null;
  onClose: () => void;
}

export interface IClientShellProps {
  children: React.ReactNode;
  userEmail?: string | null;
  userRole?: string | null;
  /** Render only the page: no nav, cart or footer (used by the coming-soon page) */
  bare?: boolean;
}

// ─── Order Tracking & Snapshot ────────────────────────────────
export type TrackingFulfillmentType = "delivery" | "pickup" | "dine-in";

export type TrackingStatusStep =
  | "confirmed"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface ITrackingSnapshotItem {
  id: string;
  title: string;
  unit: string | null;
  imageUrl: string | null;
  quantity: number;
  lineUnitPrice: number;
  lineTotal: number;
  selectedModifiers: {
    groupName: string;
    optionName: string;
    priceDelta: number;
  }[];
}

export interface ITrackingOrderSnapshot {
  orderId: string;
  orderNumber: string;
  placedAt: string;
  fulfillmentType: TrackingFulfillmentType;
  fulfillmentDetails: {
    address?: string;
    phone?: string;
    branch?: string;
    tableNumber?: string;
  };
  status: TrackingStatusStep;
  estimatedMinutesRemaining: number;
  /** What is left of the 45–60 mins, e.g. "45–60 mins", "12–27 mins", "almost ready" */
  readyText?: string;
  /** Cook-later orders not started yet: "Saturday at 10am" */
  scheduledText?: string;
  /** Delivery: kitchen time left + the estimated ride, in minutes (the early end); null when the points aren't known */
  etaMinutes?: number | null;
  /** The late end of the same estimate */
  etaMaxMinutes?: number | null;
  /** Delivery: the kitchen and the customer's real map points (either may be null) */
  map?: { kitchen: { lat: number; lng: number } | null; customer: { lat: number; lng: number } | null } | null;
  /** Set once a Chowdeck rider is booked */
  courier?: { label: string | null; riderName: string | null; riderPhone: string | null } | null;
  isDelayed: boolean;
  delayMessage?: string;
  cancellationReason?: string;
  items: ITrackingSnapshotItem[];
  subtotal: number;
  deliveryFee: number;
  /** Takeaway packs (0 for dine-in and older orders) */
  packFee?: number;
  /** Taken off the food by a promo or referral code */
  discount?: number;
  promoCode?: string;
  taxAndFees: number;
  total: number;
}

