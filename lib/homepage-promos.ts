import { Prisma } from "@prisma/client";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { promoStates } from "./promo-service";
import { dayEnd, dayStart, lagosDay, seasonStatus, shortDate, slideStatus, type SeasonStatus, type SlideStatus } from "./homepage-promo-rules";
import type { SeasonData, SiteSettingsInput, SlideData } from "./schemas/homepage-promos";

/** What the homepage needs for one slide. Nothing admin-only. */
export interface PublicSlide {
  id: string;
  tag: string | null;
  headline: string;
  highlight: string | null;
  body: string | null;
  /** The live code's text, from the code itself (never typed on the slide) */
  code: string | null;
  ctaLabel: string | null;
  ctaType: "DISH" | "CATEGORY" | "URL";
  ctaTarget: string | null;
  priceLabel: string | null;
  /** "31 Dec", when the slide should show its end date */
  endsLabel: string | null;
  imageUrl: string | null;
  theme: "MAROON" | "BLUSH" | "GOLD";
}

export interface PublicSeason {
  id: string;
  title: string;
  chipLabel: string;
  badgeLabel: string;
  /** "6 Jan" */
  endsLabel: string | null;
  bento: { tag: string | null; title: string; text: string | null; ctaLabel: string; imageUrl: string | null } | null;
  dishes: { menuItemId: string; badgeLabel: string }[];
}

export interface HomepagePromos {
  slides: PublicSlide[];
  autoplaySeconds: number;
  season: PublicSeason | null;
}

const EMPTY: HomepagePromos = { slides: [], autoplaySeconds: 5, season: null };

function settingsOf(row: { promoSliderEnabled: boolean; autoplaySeconds: number } | null) {
  return { promoSliderEnabled: row?.promoSliderEnabled ?? true, autoplaySeconds: row?.autoplaySeconds ?? 5 };
}

/**
 * The slides and season live right now. Never throws: if anything goes wrong (or the tables don't exist yet), the
 * homepage simply shows without them.
 */
export async function getHomepagePromos(now = new Date()): Promise<HomepagePromos> {
  try {
    const [settingsRow, slides, seasons] = await Promise.all([
      db.siteSettings.findUnique({ where: { id: "default" } }),
      db.promoSlide.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
      db.season.findMany({
        where: { isActive: true },
        orderBy: [{ startsAt: "asc" }, { createdAt: "asc" }],
        include: { dishes: { orderBy: { sortOrder: "asc" } } },
      }),
    ]);
    const settings = settingsOf(settingsRow);
    const codes = await promoStates([...new Set(slides.map((s) => s.promoCodeId).filter((v): v is string => !!v))], now);

    const live = settings.promoSliderEnabled
      ? slides.filter((s) => slideStatus(s, now, true, s.promoCodeId ? codes.get(s.promoCodeId)?.state === "live" : null) === "Live")
      : [];

    const season = seasons.find((s) => seasonStatus(s, now) === "Live") ?? null;

    return {
      autoplaySeconds: settings.autoplaySeconds,
      slides: live.map((s) => {
        const code = s.promoCodeId ? codes.get(s.promoCodeId) : undefined;
        const ends = s.endsAt ?? code?.endsAt ?? null;
        return {
          id: s.id,
          tag: s.tag,
          headline: s.headline,
          highlight: s.highlight,
          body: s.body,
          code: code?.code ?? null,
          ctaLabel: s.ctaLabel,
          ctaType: s.ctaType,
          ctaTarget: s.ctaTarget,
          priceLabel: s.priceLabel,
          endsLabel: s.showEndDate && ends ? shortDate(ends) : null,
          imageUrl: s.imageUrl,
          theme: s.theme,
        };
      }),
      season: season && {
        id: season.id,
        title: season.title,
        chipLabel: season.chipLabel,
        badgeLabel: season.badgeLabel,
        endsLabel: season.endsAt ? shortDate(season.endsAt) : null,
        bento: season.bentoTitle
          ? { tag: season.bentoTag, title: season.bentoTitle, text: season.bentoText, ctaLabel: season.bentoCtaLabel || `See ${season.chipLabel} menu`, imageUrl: season.bentoImageUrl }
          : null,
        dishes: season.dishes.map((d) => ({ menuItemId: d.menuItemId, badgeLabel: d.badgeLabel || season.badgeLabel })),
      },
    };
  } catch (err) {
    console.error("[homepage-promos] couldn't load slides and seasons:", err);
    return EMPTY;
  }
}

// ───────────────────────── admin ─────────────────────────

export async function getAdminPromos(now = new Date()) {
  const [settingsRow, slides, seasons, dishes, codes] = await Promise.all([
    db.siteSettings.findUnique({ where: { id: "default" } }),
    db.promoSlide.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    db.season.findMany({ orderBy: [{ createdAt: "desc" }], include: { dishes: { orderBy: { sortOrder: "asc" } } } }),
    db.menuItem.findMany({ orderBy: [{ category: { displayOrder: "asc" } }, { title: "asc" }], select: { id: true, title: true, basePrice: true, imageUrl: true, category: { select: { title: true } } } }),
    db.promoCode.findMany({ where: { kind: "PROMO" }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, code: true } }),
  ]);
  const settings = settingsOf(settingsRow);
  const states = await promoStates([...new Set(slides.map((s) => s.promoCodeId).filter((v): v is string => !!v))], now);

  return {
    settings,
    dishes: dishes.map((d) => ({ id: d.id, title: d.title, price: Number(d.basePrice), imageUrl: d.imageUrl, category: d.category.title })),
    categories: [...new Set(dishes.map((d) => d.category.title))],
    codes: codes.map((c) => ({ id: c.id, code: c.code })),
    slides: slides.map((s) => {
      const code = s.promoCodeId ? states.get(s.promoCodeId) : undefined;
      const status: SlideStatus = slideStatus(s, now, settings.promoSliderEnabled, s.promoCodeId ? code?.state === "live" : null);
      return {
        id: s.id,
        status,
        codeText: code?.code ?? null,
        codeState: code?.state ?? null,
        input: {
          tag: s.tag ?? "",
          headline: s.headline,
          highlight: s.highlight ?? "",
          body: s.body ?? "",
          promoCodeId: s.promoCodeId,
          ctaLabel: s.ctaLabel ?? "",
          ctaType: s.ctaType,
          ctaTarget: s.ctaTarget ?? "",
          priceLabel: s.priceLabel ?? "",
          showEndDate: s.showEndDate,
          imageUrl: s.imageUrl ?? "",
          theme: s.theme,
          startsOn: lagosDay(s.startsAt),
          endsOn: lagosDay(s.endsAt),
          weekdays: s.weekdays,
        },
        isActive: s.isActive,
        endsLabel: s.showEndDate && (s.endsAt ?? code?.endsAt) ? shortDate((s.endsAt ?? code?.endsAt)!) : null,
      };
    }),
    seasons: seasons.map((s) => {
      const status: SeasonStatus = seasonStatus(s, now);
      return {
        id: s.id,
        status,
        isActive: s.isActive,
        endsLabel: s.endsAt ? shortDate(s.endsAt) : null,
        input: {
          name: s.name,
          title: s.title,
          chipLabel: s.chipLabel,
          badgeLabel: s.badgeLabel,
          bentoTag: s.bentoTag ?? "",
          bentoTitle: s.bentoTitle ?? "",
          bentoText: s.bentoText ?? "",
          bentoCtaLabel: s.bentoCtaLabel ?? "",
          bentoImageUrl: s.bentoImageUrl ?? "",
          startsOn: lagosDay(s.startsAt),
          endsOn: lagosDay(s.endsAt),
          autoHideAtEnd: s.autoHideAtEnd,
          dishes: s.dishes.map((d) => ({ menuItemId: d.menuItemId, badgeLabel: d.badgeLabel ?? "" })),
        },
      };
    }),
  };
}
export type AdminPromosData = Awaited<ReturnType<typeof getAdminPromos>>;

function slideColumns(s: SlideData) {
  return {
    tag: s.tag,
    headline: s.headline,
    highlight: s.highlight,
    body: s.body,
    promoCodeId: s.promoCodeId,
    ctaLabel: s.ctaLabel,
    ctaType: s.ctaType,
    ctaTarget: s.ctaTarget,
    priceLabel: s.priceLabel,
    showEndDate: s.showEndDate,
    imageUrl: s.imageUrl,
    theme: s.theme,
    startsAt: dayStart(s.startsOn),
    endsAt: dayEnd(s.endsOn),
    weekdays: [...new Set(s.weekdays)].sort(),
  };
}

async function checkSlideTargets(s: SlideData) {
  if (s.promoCodeId && !(await db.promoCode.findFirst({ where: { id: s.promoCodeId, kind: "PROMO" }, select: { id: true } }))) {
    throw new UserFacingError("That promo code no longer exists. Pick another.");
  }
  if (s.ctaType === "DISH" && s.ctaTarget && !(await db.menuItem.findUnique({ where: { id: s.ctaTarget }, select: { id: true } }))) {
    throw new UserFacingError("That dish no longer exists. Pick another.");
  }
}

export async function createSlide(s: SlideData) {
  await checkSlideTargets(s);
  const last = await db.promoSlide.aggregate({ _max: { sortOrder: true } });
  await db.promoSlide.create({ data: { ...slideColumns(s), sortOrder: (last._max.sortOrder ?? 0) + 1 } });
}

export async function updateSlide(id: string, s: SlideData) {
  await checkSlideTargets(s);
  const res = await db.promoSlide.updateMany({ where: { id }, data: slideColumns(s) });
  if (res.count === 0) throw new UserFacingError("That slide no longer exists.");
}

export async function setSlideActive(id: string, isActive: boolean) {
  const res = await db.promoSlide.updateMany({ where: { id }, data: { isActive } });
  if (res.count === 0) throw new UserFacingError("That slide no longer exists.");
}

export async function deleteSlide(id: string) {
  await db.promoSlide.deleteMany({ where: { id } });
}

/** Swaps a slide with its neighbour, then renumbers all of them 1, 2, 3… */
export async function moveSlide(id: string, direction: "up" | "down") {
  const all = await db.promoSlide.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = all.findIndex((s) => s.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return;
  [all[i], all[j]] = [all[j], all[i]];
  await db.$transaction(all.map((s, n) => db.promoSlide.update({ where: { id: s.id }, data: { sortOrder: n + 1 } })));
}

export async function saveSiteSettings(adminId: string, s: SiteSettingsInput) {
  await db.siteSettings.upsert({ where: { id: "default" }, create: { id: "default", ...s, updatedById: adminId }, update: { ...s, updatedById: adminId } });
}

function seasonColumns(s: SeasonData) {
  return {
    name: s.name,
    title: s.title,
    chipLabel: s.chipLabel,
    badgeLabel: s.badgeLabel,
    bentoTag: s.bentoTag,
    bentoTitle: s.bentoTitle,
    bentoText: s.bentoText,
    bentoCtaLabel: s.bentoCtaLabel,
    bentoImageUrl: s.bentoImageUrl,
    startsAt: dayStart(s.startsOn),
    endsAt: dayEnd(s.endsOn),
    autoHideAtEnd: s.autoHideAtEnd,
  };
}

async function checkDishes(s: SeasonData) {
  if (s.dishes.length === 0) return;
  const found = await db.menuItem.count({ where: { id: { in: s.dishes.map((d) => d.menuItemId) } } });
  if (found !== s.dishes.length) throw new UserFacingError("One of the dishes no longer exists. Remove it and save again.");
}

const dishRows = (s: SeasonData) => s.dishes.map((d, n) => ({ menuItemId: d.menuItemId, badgeLabel: d.badgeLabel, sortOrder: n + 1 }));

/** A new season starts switched off, so it never appears before the admin is happy with it. */
export async function createSeason(s: SeasonData) {
  await checkDishes(s);
  await db.season.create({ data: { ...seasonColumns(s), isActive: false, dishes: { create: dishRows(s) } } });
}

export async function updateSeason(id: string, s: SeasonData) {
  await checkDishes(s);
  try {
    await db.$transaction([
      db.season.update({ where: { id }, data: seasonColumns(s) }),
      db.seasonDish.deleteMany({ where: { seasonId: id } }),
      db.seasonDish.createMany({ data: dishRows(s).map((d) => ({ ...d, seasonId: id })) }),
    ]);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") throw new UserFacingError("That season no longer exists.");
    throw err;
  }
}

/** Only one season shows at a time, so switching one on switches the others off. */
export async function setSeasonActive(id: string, isActive: boolean) {
  await db.$transaction(async (tx) => {
    const res = await tx.season.updateMany({ where: { id }, data: { isActive } });
    if (res.count === 0) throw new UserFacingError("That season no longer exists.");
    if (isActive) await tx.season.updateMany({ where: { id: { not: id }, isActive: true }, data: { isActive: false } });
  });
}

/** "Christmas 2026" → "Christmas 2026 (copy)", switched off, same dishes, no dates (set the new ones before switching on). */
export async function copySeason(id: string) {
  const s = await db.season.findUnique({ where: { id }, include: { dishes: { orderBy: { sortOrder: "asc" } } } });
  if (!s) throw new UserFacingError("That season no longer exists.");
  const { id: _id, createdAt: _c, updatedAt: _u, dishes, ...rest } = s;
  void _id; void _c; void _u;
  await db.season.create({
    data: {
      ...rest,
      name: `${s.name} (copy)`.slice(0, 60),
      isActive: false,
      startsAt: null,
      endsAt: null,
      dishes: { create: dishes.map((d) => ({ menuItemId: d.menuItemId, badgeLabel: d.badgeLabel, sortOrder: d.sortOrder })) },
    },
  });
}

export async function deleteSeason(id: string) {
  await db.season.deleteMany({ where: { id } });
}
