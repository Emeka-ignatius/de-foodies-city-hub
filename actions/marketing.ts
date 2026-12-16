"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "../auth";
import { guard, UserFacingError } from "../lib/action-result";
import { createPromo, deletePromo, setPromoActive, updatePromo } from "../lib/promo-service";
import { saveReferralSettings } from "../lib/referral-service";
import { PromoInputSchema, ReferralSettingsSchema, type PromoInput, type ReferralSettingsInput } from "../lib/schemas/promo";

async function requireAdmin() {
  const user = (await auth())?.user;
  if (!user || (user.role !== "ADMIN" && user.role !== "SYSTEM_ADMIN")) throw new UserFacingError("Only admins can manage codes.");
  return user.id;
}

const run = <T>(fn: (adminId: string) => Promise<T>) =>
  guard(async () => {
    const r = await fn(await requireAdmin());
    revalidatePath("/admin/marketing", "layout");
    return r;
  });

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const r = schema.safeParse(input);
  if (!r.success) throw new UserFacingError(r.error.issues[0]?.message ?? "Please check the form and try again.");
  return r.data;
}

export async function createPromoAction(input: PromoInput) {
  return run((id) => createPromo(id, parse(PromoInputSchema, input)));
}
export async function updatePromoAction(promoId: string, input: PromoInput) {
  return run(() => updatePromo(String(promoId), parse(PromoInputSchema, input)));
}
export async function setPromoActiveAction(promoId: string, active: boolean) {
  return run(() => setPromoActive(String(promoId), active === true));
}
export async function deletePromoAction(promoId: string) {
  return run(() => deletePromo(String(promoId)));
}
export async function saveReferralSettingsAction(input: ReferralSettingsInput) {
  return run((id) => saveReferralSettings(id, parse(ReferralSettingsSchema, input)));
}
