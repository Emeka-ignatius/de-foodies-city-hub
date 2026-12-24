import { z } from "zod";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { siteStatus, type SiteStatus } from "./branch-pause";

const MAX_PAUSE_DAYS = 30;
const DAY_MS = 86_400_000;

export const PauseInputSchema = z
  .object({
    branchId: z.string().min(1).max(40),
    mode: z.enum(["LATER", "STOP"]),
    /** "2026-12-25T10:00": the date box's value, in Lagos time. Empty = until it is resumed (STOP only). */
    until: z.string().trim().max(40).default(""),
    note: z.string().trim().max(140, "Keep the note under 140 characters.").default(""),
  })
  .strict();
export type PauseInput = z.input<typeof PauseInputSchema>;

/** "2026-12-25T10:00" (a date box's value) read as Lagos time, UTC+1 all year. Null when it isn't one. */
export function parseLagosLocal(v: string): Date | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(v.trim());
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2]}:00+01:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Checks a pause request and turns it into what is stored. Throws a message the admin can act on. */
export function pauseFields(raw: unknown, now: Date = new Date()) {
  const parsed = PauseInputSchema.safeParse(raw);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0]?.message ?? "Check the pause details and try again.");
  const { mode, until, note } = parsed.data;

  let end: Date | null = null;
  if (until) {
    end = parseLagosLocal(until);
    if (!end) throw new UserFacingError("Choose the date and time you'll be back.");
    if (end.getTime() <= now.getTime() + 60_000) throw new UserFacingError("The time you'll be back must be in the future.");
    if (end.getTime() > now.getTime() + MAX_PAUSE_DAYS * DAY_MS) throw new UserFacingError(`Pause for up to ${MAX_PAUSE_DAYS} days at a time.`);
  }
  if (mode === "LATER" && !end) throw new UserFacingError("Choose when you'll be back, so customers can order for then.");
  return { branchId: parsed.data.branchId, pauseMode: mode, pausedUntil: end, pauseNote: note || null };
}

export async function pauseBranch(raw: unknown, now: Date = new Date()) {
  const { branchId, ...data } = pauseFields(raw, now);
  const branch = await db.branch.findUnique({ where: { id: branchId }, select: { isActive: true } });
  if (!branch) throw new UserFacingError("That branch wasn't found.");
  if (!branch.isActive) throw new UserFacingError("This branch is switched off. Switch it on first, then pause it.");
  await db.branch.update({ where: { id: branchId }, data });
  clearSiteStatusCache();
}

export async function resumeBranch(branchId: string) {
  const res = await db.branch.updateMany({ where: { id: branchId }, data: { pauseMode: null, pausedUntil: null, pauseNote: null } });
  if (res.count === 0) throw new UserFacingError("That branch wasn't found.");
  clearSiteStatusCache();
}

// ───────────────────────────── the public status ─────────────────────────────

let cache: { at: number; value: SiteStatus } | null = null;
const TTL_MS = 10_000;

export function clearSiteStatusCache() {
  cache = null;
}

/** What the site is doing right now, for the cart and checkout (kept for a few seconds: every visitor asks). */
export async function getSiteStatus(now: Date = new Date()): Promise<SiteStatus> {
  if (cache && now.getTime() - cache.at < TTL_MS) return cache.value;
  const rows = await db.branch.findMany({ orderBy: { createdAt: "asc" } });
  const value = siteStatus(rows, now);
  cache = { at: now.getTime(), value };
  return value;
}
