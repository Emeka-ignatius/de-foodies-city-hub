/**
 * When homepage slides and seasons show. Pure functions (no database), shared by the homepage and the admin page.
 * Every date rule uses Lagos time.
 */

const LAGOS_OFFSET_MS = 60 * 60 * 1000;

/** 0 = Sunday … 6 = Saturday, in Lagos. */
export const lagosWeekday = (now: Date) => new Date(now.getTime() + LAGOS_OFFSET_MS).getUTCDay();

/** "31 Dec" */
export const shortDate = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short" }).format(d);

/** "2026-12-31" in Lagos, for date inputs */
export const lagosDay = (d: Date | null) => (d ? new Date(d.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10) : null);
/** The first and last moment of a Lagos day */
export const dayStart = (d: string | null) => (d ? new Date(`${d}T00:00:00+01:00`) : null);
export const dayEnd = (d: string | null) => (d ? new Date(`${d}T23:59:59.999+01:00`) : null);

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface SlideTiming {
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  weekdays: number[];
  promoCodeId: string | null;
}

export type SlideStatus = "Live" | "Scheduled" | "Paused" | "Ended" | "Not today" | "Code not live" | "Hidden";

/**
 * Where a slide stands. Only "Live" slides show. A slide tied to a code goes when the code is paused, ended or used
 * up; "Hidden" means the slide is fine but the whole slider is switched off.
 */
export function slideStatus(s: SlideTiming, now: Date, sliderOn: boolean, promoLive: boolean | null): SlideStatus {
  if (!s.isActive) return "Paused";
  if (s.endsAt && s.endsAt < now) return "Ended";
  if (s.startsAt && s.startsAt > now) return "Scheduled";
  if (s.promoCodeId && !promoLive) return "Code not live";
  if (s.weekdays.length > 0 && !s.weekdays.includes(lagosWeekday(now))) return "Not today";
  if (!sliderOn) return "Hidden";
  return "Live";
}

export interface SeasonTiming {
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
  autoHideAtEnd: boolean;
}

export type SeasonStatus = "Live" | "Off" | "Scheduled" | "Ended";

export function seasonStatus(s: SeasonTiming, now: Date): SeasonStatus {
  if (!s.isActive) return "Off";
  if (s.startsAt && s.startsAt > now) return "Scheduled";
  if (s.autoHideAtEnd && s.endsAt && s.endsAt < now) return "Ended";
  return "Live";
}
