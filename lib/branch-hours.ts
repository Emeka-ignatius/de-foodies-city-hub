/**
 * When a branch cooks. Pure functions (no database), shared by checkout, the order rules, the kitchen and admin, so
 * "is Festac open?" always gets the same answer. Everything is Lagos time: UTC+1 all year, no daylight saving.
 */

export interface BranchHours {
  /** 0 = Sunday … 6 = Saturday */
  openDays: number[];
  /** "10:00", 24-hour. Both empty = all day on open days. */
  opensAt: string | null;
  closesAt: string | null;
  /** A pause: not cooking now before this moment, whatever the hours say. The normal hours apply again after it. */
  closedUntil?: Date | null;
}

const LAGOS_OFFSET_MS = 3600_000;
const DAY_MS = 86_400_000;
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
export const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const DAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "09:30" → 570. Anything else → null. */
export function parseHm(v: string | null | undefined): number | null {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((v ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Opening window in minutes after Lagos midnight. Missing or back-to-front times mean all day. */
function openWindow(h: BranchHours): { open: number; close: number } {
  const open = parseHm(h.opensAt);
  const close = parseHm(h.closesAt);
  if (open == null && close == null) return { open: 0, close: 1440 };
  const o = open ?? 0;
  const c = close ?? 1440;
  return c > o ? { open: o, close: c } : { open: 0, close: 1440 };
}

/** Missing days (an older row, a test double) mean every day; an empty list means closed. */
function days(h: BranchHours): number[] {
  if (!Array.isArray(h.openDays)) return ALL_DAYS;
  return h.openDays.filter((x) => Number.isInteger(x) && x >= 0 && x <= 6);
}

/** Lagos midnight (as a UTC instant) of the day `now` falls on, plus that day's weekday and minute. */
function lagosDay(now: Date): { midnight: number; weekday: number; minute: number } {
  const local = now.getTime() + LAGOS_OFFSET_MS;
  const midnightLocal = Math.floor(local / DAY_MS) * DAY_MS;
  return {
    midnight: midnightLocal - LAGOS_OFFSET_MS,
    weekday: new Date(midnightLocal).getUTCDay(),
    minute: Math.floor((local - midnightLocal) / 60_000),
  };
}

export function isOpenAt(h: BranchHours, now: Date = new Date()): boolean {
  if (h.closedUntil && now.getTime() < h.closedUntil.getTime()) return false;
  const { weekday, minute } = lagosDay(now);
  if (!days(h).includes(weekday)) return false;
  const w = openWindow(h);
  return minute >= w.open && minute < w.close;
}

/** `now` if it's open; otherwise the next time it opens (within a week). Null when it never opens. */
export function nextOpening(h: BranchHours, now: Date = new Date()): Date | null {
  // Under a pause, look from when the pause ends: it may be open the moment it does, or only at the next opening time.
  const from = h.closedUntil && h.closedUntil.getTime() > now.getTime() ? h.closedUntil : now;
  if (isOpenAt(h, from)) return from;
  const open = days(h);
  if (open.length === 0) return null;
  const w = openWindow(h);
  const today = lagosDay(from);
  for (let d = 0; d <= 8; d++) {
    const midnight = today.midnight + d * DAY_MS;
    const weekday = (today.weekday + d) % 7;
    if (!open.includes(weekday)) continue;
    const at = midnight + w.open * 60_000;
    if (at > from.getTime()) return new Date(at);
  }
  return null;
}

/** 600 → "10am", 630 → "10:30am", 0 → "midnight". */
export function clockText(minute: number): string {
  const m = ((minute % 1440) + 1440) % 1440;
  if (m === 0) return "midnight";
  if (m === 720) return "noon";
  const h = Math.floor(m / 60);
  const mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}${mm ? `:${String(mm).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
}

/** [6, 0] → "Sat & Sun", [1,2,3,4,5] → "Mon–Fri", all → "Every day". */
export function daysText(openDays: number[]): string {
  const set = new Set(openDays);
  if (ALL_DAYS.every((d) => set.has(d))) return "Every day";
  if (set.size === 0) return "Closed";
  // Walk the week starting Monday so weekends read naturally ("Sat & Sun", "Mon–Fri").
  const week = [1, 2, 3, 4, 5, 6, 0];
  const runs: number[][] = [];
  for (const d of week) {
    if (!set.has(d)) continue;
    const last = runs[runs.length - 1];
    if (last && week.indexOf(last[last.length - 1]) === week.indexOf(d) - 1) last.push(d);
    else runs.push([d]);
  }
  return runs
    .map((r) => (r.length === 1 ? DAY_SHORT[r[0]] : r.length === 2 ? `${DAY_SHORT[r[0]]} & ${DAY_SHORT[r[1]]}` : `${DAY_SHORT[r[0]]}–${DAY_SHORT[r[r.length - 1]]}`))
    .join(", ");
}

/** "Sat & Sun, 10am–8pm" or "Every day". */
export function hoursText(h: BranchHours): string {
  const d = daysText(days(h));
  const w = openWindow(h);
  if (d === "Closed") return d;
  return w.open === 0 && w.close === 1440 ? d : `${d}, ${clockText(w.open)}–${clockText(w.close)}`;
}

/** "today at 10am", "tomorrow at 10am", "Saturday at 10am". */
export function whenText(at: Date, now: Date = new Date()): string {
  const a = lagosDay(at);
  const n = lagosDay(now);
  const diff = Math.round((a.midnight - n.midnight) / DAY_MS);
  const day = diff === 0 ? "today" : diff === 1 ? "tomorrow" : DAY_LONG[a.weekday];
  return `${day} at ${clockText(a.minute)}`;
}

/** Open right now, or when it opens next, in words for the customer. */
export function openStatus(h: BranchHours, now: Date = new Date()): { open: boolean; text: string; next: Date | null } {
  if (isOpenAt(h, now)) return { open: true, text: "Open now", next: now };
  const next = nextOpening(h, now);
  return { open: false, text: next ? `Opens ${whenText(next, now)}` : "Closed", next };
}

export const EVERY_DAY: BranchHours = { openDays: ALL_DAYS, opensAt: null, closesAt: null };
