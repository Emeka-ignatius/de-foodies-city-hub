"use client";

/**
 * Cart store — React context + useReducer (no extra deps).
 * Provides the full cart state and actions to any component in the tree.
 */

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
} from "react";
import { ICartItem, ICartState, ISelectedModifier } from "./types";
import type { LocatedAddress } from "@/components/delivery/AddressSearch";
import { tokenAlive } from "./delivery-token";
import { cartParams, metaTrack } from "./meta-pixel";
import { footprint } from "./footprints";

/** Where the order is going, kept with the cart so the price shown in the cart is the one checkout starts from. */
export interface DeliveryDraft {
  address: string;
  /** Set once the address has been searched and priced */
  located: LocatedAddress | null;
}

const EMPTY_DELIVERY: DeliveryDraft = { address: "", located: null };

// ─── Types ────────────────────────────────────────────────────

type CartAction =
  | { type: "ADD_ITEM"; payload: Omit<ICartItem, "cartLineId" | "lineTotal"> }
  | { type: "REMOVE_ITEM"; cartLineId: string }
  | { type: "UPDATE_QTY"; cartLineId: string; quantity: number }
  | { type: "MARK_UNAVAILABLE"; menuItemId: string }
  | { type: "OPEN_CART" }
  | { type: "CLOSE_CART" }
  | { type: "TOGGLE_CART" }
  | { type: "CLEAR_CART" }
  | { type: "HYDRATE_CART"; payload: ICartItem[] };

// ─── Helpers ──────────────────────────────────────────────────
function buildCartLineId(
  menuItemId: string,
  modifiers: ISelectedModifier[],
): string {
  const modKey = modifiers
    .map((m) => m.optionId)
    .sort()
    .join("_");
  return `${menuItemId}__${modKey}`;
}

function calcLineTotal(lineUnitPrice: number, qty: number) {
  return Math.round(lineUnitPrice * qty * 100) / 100;
}

// ─── Reducer ──────────────────────────────────────────────────
function cartReducer(state: ICartState, action: CartAction): ICartState {
  switch (action.type) {
    case "HYDRATE_CART":
      return { ...state, items: action.payload };

    case "ADD_ITEM": {
      const cartLineId = buildCartLineId(
        action.payload.menuItemId,
        action.payload.selectedModifiers,
      );
      const existing = state.items.find((i) => i.cartLineId === cartLineId);

      if (existing) {
        // Increment existing line
        return {
          ...state,
          items: state.items.map((i) =>
            i.cartLineId === cartLineId
              ? {
                  ...i,
                  quantity: i.quantity + action.payload.quantity,
                  lineTotal: calcLineTotal(
                    i.lineUnitPrice,
                    i.quantity + action.payload.quantity,
                  ),
                }
              : i,
          ),
        };
      }

      const newItem: ICartItem = {
        ...action.payload,
        cartLineId,
        lineTotal: calcLineTotal(
          action.payload.lineUnitPrice,
          action.payload.quantity,
        ),
      };
      return { ...state, items: [...state.items, newItem] };
    }

    case "REMOVE_ITEM":
      return {
        ...state,
        items: state.items.filter((i) => i.cartLineId !== action.cartLineId),
      };

    case "UPDATE_QTY": {
      if (action.quantity <= 0) {
        return {
          ...state,
          items: state.items.filter((i) => i.cartLineId !== action.cartLineId),
        };
      }
      return {
        ...state,
        items: state.items.map((i) =>
          i.cartLineId === action.cartLineId
            ? {
                ...i,
                quantity: action.quantity,
                lineTotal: calcLineTotal(i.lineUnitPrice, action.quantity),
              }
            : i,
        ),
      };
    }

    case "MARK_UNAVAILABLE":
      return {
        ...state,
        items: state.items.map((i) =>
          i.menuItemId === action.menuItemId ? { ...i, isAvailable: false } : i,
        ),
      };

    case "OPEN_CART":
      return { ...state, isOpen: true };
    case "CLOSE_CART":
      return { ...state, isOpen: false };
    case "TOGGLE_CART":
      return { ...state, isOpen: !state.isOpen };
    case "CLEAR_CART":
      return { ...state, items: [] };

    default:
      return state;
  }
}

// ─── Context ──────────────────────────────────────────────────
interface CartContextValue {
  items: ICartItem[];
  isOpen: boolean;
  itemCount: number;
  subtotal: number;
  addItem: (payload: Omit<ICartItem, "cartLineId" | "lineTotal">) => void;
  removeItem: (cartLineId: string) => void;
  updateQty: (cartLineId: string, quantity: number) => void;
  markUnavailable: (menuItemId: string) => void;
  openCart: () => void;
  closeCart: () => void;
  toggleCart: () => void;
  clearCart: () => void;
  delivery: DeliveryDraft;
  setDeliveryAddress: (address: string) => void;
  setDeliveryLocation: (located: LocatedAddress | null) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────
export const CartProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, dispatch] = useReducer(cartReducer, {
    items: [],
    isOpen: false,
  });
  const [isHydrated, setIsHydrated] = React.useState(false);
  const [delivery, setDelivery] = React.useState<DeliveryDraft>(EMPTY_DELIVERY);

  React.useEffect(() => {
    try {
      const saved = localStorage.getItem("df_cart_items");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          dispatch({ type: "HYDRATE_CART", payload: parsed });
        }
      }
    } catch {
      // Ignore storage read errors
    }
    try {
      const d = JSON.parse(localStorage.getItem("df_delivery") ?? "null");
      if (d && typeof d.address === "string") {
        // The priced point expires (it is signed for a few hours): keep the typed address, drop a stale price.
        const located = d.located && tokenAlive(d.located.token) ? d.located : null;
        // Restoring from storage has to wait until after mount (the server render can't know it)
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDelivery({ address: d.address.slice(0, 200), located });
      }
    } catch {
      // Ignore storage read errors
    }
    setIsHydrated(true);
  }, []);

  React.useEffect(() => {
    if (isHydrated) {
      try {
        localStorage.setItem("df_cart_items", JSON.stringify(state.items));
      } catch {
        // Ignore storage write errors
      }
    }
  }, [state.items, isHydrated]);

  React.useEffect(() => {
    if (isHydrated) {
      try {
        localStorage.setItem("df_delivery", JSON.stringify(delivery));
      } catch {
        // Ignore storage write errors
      }
    }
  }, [delivery, isHydrated]);

  // Editing the address clears its price, so the fee shown always belongs to the address shown.
  const setDeliveryAddress = useCallback((address: string) => setDelivery((d) => ({ address, located: d.located && address === d.address ? d.located : null })), []);
  const setDeliveryLocation = useCallback((located: LocatedAddress | null) => setDelivery((d) => ({ ...d, located })), []);


  const itemCount = useMemo(
    () => state.items.reduce((acc, i) => acc + i.quantity, 0),
    [state.items],
  );

  const subtotal = useMemo(
    () => state.items.reduce((acc, i) => acc + i.lineTotal, 0),
    [state.items],
  );

  const addItem = useCallback((payload: Omit<ICartItem, "cartLineId" | "lineTotal">) => {
    dispatch({ type: "ADD_ITEM", payload });
    metaTrack("AddToCart", { ...cartParams([payload]), content_name: payload.title });
    footprint("add_to_cart", { menuItemId: payload.menuItemId, label: payload.title, value: payload.lineUnitPrice * payload.quantity, path: window.location.pathname });
  }, []);
  const removeItem = useCallback(
    (cartLineId: string) => dispatch({ type: "REMOVE_ITEM", cartLineId }),
    [],
  );
  const updateQty = useCallback(
    (cartLineId: string, quantity: number) =>
      dispatch({ type: "UPDATE_QTY", cartLineId, quantity }),
    [],
  );
  const markUnavailable = useCallback(
    (menuItemId: string) => dispatch({ type: "MARK_UNAVAILABLE", menuItemId }),
    [],
  );
  const openCart = useCallback(() => dispatch({ type: "OPEN_CART" }), []);
  const closeCart = useCallback(() => dispatch({ type: "CLOSE_CART" }), []);
  const toggleCart = useCallback(() => dispatch({ type: "TOGGLE_CART" }), []);
  const clearCart = useCallback(() => dispatch({ type: "CLEAR_CART" }), []);

  const value = useMemo<CartContextValue>(
    () => ({
      items: state.items,
      isOpen: state.isOpen,
      itemCount,
      subtotal,
      addItem,
      removeItem,
      updateQty,
      markUnavailable,
      openCart,
      closeCart,
      toggleCart,
      clearCart,
      delivery,
      setDeliveryAddress,
      setDeliveryLocation,
    }),
    [
      state.items,
      state.isOpen,
      itemCount,
      subtotal,
      addItem,
      removeItem,
      updateQty,
      markUnavailable,
      openCart,
      closeCart,
      toggleCart,
      clearCart,
      delivery,
      setDeliveryAddress,
      setDeliveryLocation,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

// ─── Hook ─────────────────────────────────────────────────────
export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside <CartProvider>");
  }
  return ctx;
}
