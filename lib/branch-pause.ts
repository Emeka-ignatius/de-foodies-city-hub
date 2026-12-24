/**
 * Pausing a branch. Pure (no database), like branch-hours.ts, so the menu, cart, checkout, order rules and admin all
 * get the same answer.
 *
 * Two kinds of pause, set from the admin Overview:
 *  - LATER: not cooking now, but still taking orders to cook when the pause ends ("We're resting today. Order now and
 *    we'll cook it tomorrow at 10am"). It works as a temporary closing time, so it reuses everything built for
 *    branches that are closed by their hours.
 *  - STOP: no orders at all, until someone resumes it or its end time passes.
 * A pause ends by itself at `pausedUntil`: nothing has to be switched back on.
 */

import { isOpenAt, nextOpening, whenText, type BranchHours } from "./branch-hours";

export type PauseMode = "LATER" | "STOP";

export interface BranchPauseFields {
  pauseMode?: string | null;
  pausedUntil?: Date | null;
  pauseNote?: string | null;
}

export interface ActivePause {
  mode: PauseMode;
  /** When it ends; null = until someone resumes it (STOP only) */
  until: Date | null;
  note: string;
}

/** The pause that is in force right now, or null. A LATER pause without an end time can't schedule anything, so it counts as none. */
export function activePause(b: BranchPauseFields, now: Date = new Date()): ActivePause | null {
  if (b.pauseMode !== "LATER" && b.pauseMode !== "STOP") return null;
  const until = b.pausedUntil ?? null;
  if (until && until.getTime() <= now.getTime()) return null;
  if (b.pauseMode === "LATER" && !until) return null;
  return { mode: b.pauseMode, until, note: (b.pauseNote ?? "").trim() };
}

/** Switched on and not on a full stop: it can take an order, for now or for later. */
export function takesOrders(b: { isActive: boolean } & BranchPauseFields, now: Date = new Date()): boolean {
  return b.isActive && activePause(b, now)?.mode !== "STOP";
}

/** The branch's opening hours with a LATER pause applied. */
export function hoursWithPause(b: BranchHours & BranchPauseFields, now: Date = new Date()): BranchHours {
  const p = activePause(b, now);
  return { openDays: b.openDays, opensAt: b.opensAt, closesAt: b.closesAt, closedUntil: p?.mode === "LATER" ? p.until : null };
}

// ───────────────────────────── what the whole site is doing ─────────────────────────────

export type SiteStatus =
  | { kind: "open" }
  /** Nobody is cooking now, but orders are taken and cooked at `at` */
  | { kind: "later"; at: string; atText: string; note: string }
  /** No orders at all. `at` is when they are expected back, when known. */
  | { kind: "stopped"; at: string | null; atText: string | null; note: string };

type Row = BranchHours & BranchPauseFields & { isActive: boolean };

/**
 * Open: some branch that takes orders is cooking now. Later: none is, but one will be. Stopped: no branch takes orders.
 * No branches at all (an unseeded database) reads as open so the site isn't blocked by missing data.
 */
export function siteStatus(branches: Row[], now: Date = new Date()): SiteStatus {
  if (branches.length === 0) return { kind: "open" };
  const note = branches.map((b) => activePause(b, now)?.note ?? "").find(Boolean) ?? "";

  const taking = branches.filter((b) => takesOrders(b, now));
  if (taking.length === 0) {
    const ends = branches
      .filter((b) => b.isActive)
      .map((b) => activePause(b, now)?.until ?? null)
      .filter((d): d is Date => !!d)
      .sort((a, b) => a.getTime() - b.getTime());
    const at = ends[0] ?? null;
    return { kind: "stopped", at: at?.toISOString() ?? null, atText: at ? whenText(at, now) : null, note };
  }
  if (taking.some((b) => isOpenAt(hoursWithPause(b, now), now))) return { kind: "open" };

  const soonest = taking
    .map((b) => ({ b, at: nextOpening(hoursWithPause(b, now), now) }))
    .filter((x): x is { b: Row; at: Date } => !!x.at)
    .sort((x, y) => x.at.getTime() - y.at.getTime())[0];
  if (!soonest) return { kind: "stopped", at: null, atText: null, note };
  return {
    kind: "later",
    at: soonest.at.toISOString(),
    atText: whenText(soonest.at, now),
    note: activePause(soonest.b, now)?.note || note,
  };
}

/** The words for a status, shared by the menu, cart and checkout so they never disagree. */
export function statusCopy(s: SiteStatus): { title: string; body: string; /** `body` without the "look around the menu" line, for the cart and checkout */ detail: string } | null {
  if (s.kind === "open") return null;
  if (s.kind === "later") {
    const detail = `${s.note ? `${s.note} ` : ""}Order now and we'll start cooking ${s.atText}.`;
    return { title: "We're not cooking right now", body: detail, detail };
  }
  const detail = `${s.note ? `${s.note} ` : ""}${s.atText ? `We're back ${s.atText}.` : ""}`.trim();
  return { title: "We're not taking orders right now", body: `${detail ? `${detail} ` : ""}You can still look around the menu.`, detail };
}
