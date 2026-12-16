"use client";

import { useEffect, useRef, useState } from "react";
import { checkPromoAction } from "@/actions/orders";
import { promoDiscount, type PromoTerms } from "@/lib/promo-terms";
import { forgetCode, saveCode, savedCode } from "@/lib/visit-store";

const OFFLINE = "We couldn't check that code. Check your connection and try again.";

/**
 * The promo code on a checkout. A code from the link they opened is applied by itself. The discount follows the food
 * total as it changes; the server checks the code and works out the discount again when the order is made.
 */
export function usePromo({ food, email, phone }: { food: number; email?: string; phone?: string }) {
  const [applied, setApplied] = useState<PromoTerms | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const who = useRef({ email, phone });
  useEffect(() => {
    who.current = { email, phone };
  }, [email, phone]);

  const check = async (code: string) => {
    const r = await checkPromoAction({ code, ...who.current }).catch(() => null);
    if (r?.ok) {
      setApplied(r.data);
      setError(null);
      saveCode(r.data.code);
    } else {
      setApplied(null);
      setError(r ? r.error : OFFLINE);
      if (r) forgetCode(); // a bad code shouldn't come back on the next visit; a bad connection isn't the code's fault
    }
  };

  useEffect(() => {
    const code = savedCode();
    if (code) void check(code);
    // Once, when the checkout opens.
  }, []);

  const apply = async (code: string) => {
    if (busy || !code.trim()) return;
    setBusy(true);
    await check(code);
    setBusy(false);
  };

  const clear = (message: string | null) => {
    setApplied(null);
    setError(message);
    forgetCode();
  };

  return {
    applied,
    error,
    busy,
    discount: applied ? promoDiscount(applied, food) : 0,
    /** Food still needed before the code works; 0 when it already does */
    shortBy: applied?.minOrder ? Math.max(0, applied.minOrder - food) : 0,
    apply,
    remove: () => clear(null),
    /** The server refused it when the order was made */
    reject: (message: string) => clear(message),
    /** Ask the server again, e.g. after an order couldn't be created */
    recheck: () => applied && void check(applied.code),
    /** The order is paid: the code has done its job */
    done: () => clear(null),
  };
}

export type Promo = ReturnType<typeof usePromo>;
