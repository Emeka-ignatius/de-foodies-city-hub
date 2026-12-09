"use client";

import { useCallback, useEffect, useRef, useState, type TouchEvent } from "react";

/** Below this width the ticket is a drawer that slides up from the bottom; above it, it sits beside the menu. */
const PHONE = "(max-width: 1023px)";

/**
 * Behaviour of the phone ticket drawer: open/close, the phone's back button, swipe-down to close,
 * locking the menu behind it, and keeping fields and the pay button above the on-screen keyboard.
 */
export function useTicketDrawer() {
  const [isPhone, setIsPhone] = useState(false);
  const [open, setOpen] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const dragFrom = useRef<number | null>(null);

  /** Scrolls inside the drawer only, so the menu behind never moves. */
  const reveal = useCallback((el: HTMLElement | null, gap = 24) => {
    const body = bodyRef.current;
    if (!body || !el) return;
    const top = body.scrollTop + el.getBoundingClientRect().top - body.getBoundingClientRect().top - gap;
    body.scrollTo({ top, behavior: "smooth" });
  }, []);

  const openTicket = useCallback(() => {
    if (!window.matchMedia(PHONE).matches) return;
    // A history entry, so the phone's back button closes the ticket instead of leaving the site.
    if (!window.history.state?.pfTicket) window.history.pushState({ pfTicket: true }, "");
    setOpen(true);
  }, []);

  const closeTicket = useCallback(() => {
    (document.activeElement as HTMLElement | null)?.blur?.();
    if (window.history.state?.pfTicket) window.history.back();
    setOpen(false);
  }, []);

  /** Close without touching history: for when the page is navigating away anyway. */
  const dismiss = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const sync = () => {
      setIsPhone(mq.matches);
      if (!mq.matches) setOpen(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const onPop = (e: PopStateEvent) => setOpen(!!e.state?.pfTicket);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // While open: the menu behind doesn't scroll, and Escape closes.
  useEffect(() => {
    if (!open) return;
    const scroller = drawerRef.current?.closest<HTMLElement>(".app-shell-content");
    const before = scroller?.style.overflowY ?? "";
    if (scroller) scroller.style.overflowY = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeTicket();
    window.addEventListener("keydown", onKey);
    return () => {
      if (scroller) scroller.style.overflowY = before;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, closeTicket]);

  // The keyboard covers the bottom of the screen without resizing it, so size the drawer to what is visible.
  useEffect(() => {
    const vv = window.visualViewport;
    const el = drawerRef.current;
    if (!open || !vv || !el) return;
    const fit = () => {
      el.style.setProperty("--pf-vh", `${vv.height}px`);
      el.style.setProperty("--pf-kb", `${Math.max(0, window.innerHeight - vv.height - vv.offsetTop)}px`);
    };
    const onResize = () => {
      fit();
      const active = document.activeElement as HTMLElement | null;
      if (active && bodyRef.current?.contains(active)) reveal(active, vv.height / 4);
    };
    fit();
    vv.addEventListener("resize", onResize);
    vv.addEventListener("scroll", fit);
    return () => {
      vv.removeEventListener("resize", onResize);
      vv.removeEventListener("scroll", fit);
    };
  }, [open, reveal]);

  /** Put on the grab handle: drag it down to close. */
  const handleProps = {
    onTouchStart: (e: TouchEvent) => {
      dragFrom.current = e.touches[0].clientY;
    },
    onTouchMove: (e: TouchEvent) => {
      const el = drawerRef.current;
      if (dragFrom.current === null || !el) return;
      el.style.transition = "none";
      el.style.transform = `translateY(${Math.max(0, e.touches[0].clientY - dragFrom.current)}px)`;
    },
    onTouchEnd: (e: TouchEvent) => {
      const el = drawerRef.current;
      if (dragFrom.current === null || !el) return;
      const moved = e.changedTouches[0].clientY - dragFrom.current;
      dragFrom.current = null;
      el.style.transition = "";
      el.style.transform = "";
      if (moved > 80) closeTicket();
    },
  };

  return { isPhone, open, openTicket, closeTicket, dismiss, drawerRef, bodyRef, handleProps, reveal };
}
