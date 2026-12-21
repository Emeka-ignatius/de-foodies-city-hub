"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import {
  copySeason,
  createSeason,
  createSlide,
  deleteSeason,
  deleteSlide,
  moveSlide,
  saveSiteSettings,
  setSeasonActive,
  setSlideActive,
  updateSeason,
  updateSlide,
} from "../lib/homepage-promos";
import { SeasonInputSchema, SiteSettingsSchema, SlideInputSchema, type SeasonInput, type SiteSettingsInput, type SlideInput } from "../lib/schemas/homepage-promos";

async function requireAdmin() {
  const user = (await auth())?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) throw new UserFacingError("Only admins can change the homepage.");
  return user.id;
}

/** Every change shows on the homepage straight away (it reads fresh on each visit) and in this admin page. */
const run = <T>(fn: (adminId: string) => Promise<T>) =>
  guard(async () => {
    const r = await fn(await requireAdmin());
    revalidatePath("/admin/promos");
    revalidatePath("/");
    return r;
  });

function parse<T>(schema: z.ZodType<T, unknown>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) throw new UserFacingError(r.error.issues[0]?.message ?? "Please check the form and try again.");
  return r.data;
}

const id = (v: unknown) => {
  if (typeof v !== "string" || !v || v.length > 64) throw new UserFacingError("Something went wrong. Refresh the page and try again.");
  return v;
};

export async function createSlideAction(input: SlideInput) {
  return run(() => createSlide(parse(SlideInputSchema, input)));
}
export async function updateSlideAction(slideId: string, input: SlideInput) {
  return run(() => updateSlide(id(slideId), parse(SlideInputSchema, input)));
}
export async function setSlideActiveAction(slideId: string, active: boolean) {
  return run(() => setSlideActive(id(slideId), active === true));
}
export async function moveSlideAction(slideId: string, direction: "up" | "down") {
  return run(() => moveSlide(id(slideId), direction === "up" ? "up" : "down"));
}
export async function deleteSlideAction(slideId: string) {
  return run(() => deleteSlide(id(slideId)));
}
export async function saveSiteSettingsAction(input: SiteSettingsInput) {
  return run((adminId) => saveSiteSettings(adminId, parse(SiteSettingsSchema, input)));
}
export async function createSeasonAction(input: SeasonInput) {
  return run(() => createSeason(parse(SeasonInputSchema, input)));
}
export async function updateSeasonAction(seasonId: string, input: SeasonInput) {
  return run(() => updateSeason(id(seasonId), parse(SeasonInputSchema, input)));
}
export async function setSeasonActiveAction(seasonId: string, active: boolean) {
  return run(() => setSeasonActive(id(seasonId), active === true));
}
export async function copySeasonAction(seasonId: string) {
  return run(() => copySeason(id(seasonId)));
}
export async function deleteSeasonAction(seasonId: string) {
  return run(() => deleteSeason(id(seasonId)));
}
