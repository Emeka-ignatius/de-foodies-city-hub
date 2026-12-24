import { z } from "zod";
import { db } from "./db";
import { UserFacingError } from "./action-result";
import { hoursText, openStatus, parseHm } from "./branch-hours";
import { activePause, hoursWithPause } from "./branch-pause";
import { AddressLookupError, geocodeAddress } from "./delivery-pricing";
import { businessFacts } from "./seo";

/** Every branch for the admin page, with its hours in words and whether it's cooking right now. */
export async function listBranchesAdmin(now = new Date()) {
  const [rows, staff, first] = await Promise.all([
    db.branch.findMany({ orderBy: { createdAt: "asc" } }),
    db.user.groupBy({ by: ["branchId"], where: { branchId: { not: null }, isActive: true }, _count: true }),
    db.branch.findFirst({ orderBy: { createdAt: "asc" }, select: { id: true } }),
  ]);
  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address,
    phone: b.phone ?? "",
    latitude: b.latitude,
    longitude: b.longitude,
    isActive: b.isActive,
    openDays: b.openDays,
    opensAt: b.opensAt ?? "",
    closesAt: b.closesAt ?? "",
    hoursText: hoursText(b),
    status: !b.isActive ? "Switched off" : activePause(b, now)?.mode === "STOP" ? "Stopped (pause on the Overview)" : openStatus(hoursWithPause(b, now), now).text,
    staffCount: staff.find((s) => s.branchId === b.id)?._count ?? 0,
    /** The first branch: KITCHEN_LOCATION applies to it when it has no pin */
    isMain: b.id === first?.id,
  }));
}
export type BranchAdminRow = Awaited<ReturnType<typeof listBranchesAdmin>>[number];

const time = z
  .string()
  .trim()
  .refine((v) => v === "" || parseHm(v) != null, "Times look like 10:00 or 20:30.");

export const BranchInputSchema = z
  .object({
    name: z.string().trim().min(2, "Give the branch a name, e.g. Festac.").max(60, "Keep the name under 60 characters."),
    address: z.string().trim().min(8, "Enter the branch's full address.").max(200, "That address is too long."),
    phone: z.string().trim().max(25, "That phone number is too long.").default(""),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    openDays: z.array(z.number().int().min(0).max(6)).max(7),
    opensAt: time,
    closesAt: time,
    isActive: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if ((v.opensAt === "") !== (v.closesAt === "")) ctx.addIssue({ code: "custom", message: "Set both the opening and closing time, or leave both empty for all day." });
    else if (v.opensAt && parseHm(v.closesAt)! <= parseHm(v.opensAt)!) ctx.addIssue({ code: "custom", message: "The closing time must be after the opening time." });
    if ((v.latitude == null) !== (v.longitude == null)) ctx.addIssue({ code: "custom", message: "Find the branch on the map again." });
    if (v.isActive && v.openDays.length === 0) ctx.addIssue({ code: "custom", message: "Tick at least one day it cooks, or switch the branch off." });
  });
export type BranchInput = z.input<typeof BranchInputSchema>;

/** Create (no id) or update a branch. */
export async function saveBranch(id: string | null, input: BranchInput) {
  const parsed = BranchInputSchema.safeParse(input);
  if (!parsed.success) throw new UserFacingError(parsed.error.issues[0].message);
  const v = parsed.data;
  const data = {
    name: v.name,
    address: v.address,
    phone: v.phone || null,
    latitude: v.latitude,
    longitude: v.longitude,
    openDays: [...new Set(v.openDays)].sort(),
    opensAt: v.opensAt || null,
    closesAt: v.closesAt || null,
    isActive: v.isActive,
  };

  if (!id) {
    const b = await db.branch.create({ data });
    return { id: b.id };
  }
  const old = await db.branch.findUnique({ where: { id }, select: { address: true, latitude: true, longitude: true } });
  if (!old) throw new UserFacingError("That branch wasn't found.");
  if (!v.isActive) {
    const others = await db.branch.count({ where: { isActive: true, NOT: { id } } });
    if (others === 0) throw new UserFacingError("This is the only branch taking orders. Add or switch on another one first.");
  }
  // A new address with the old pin would send riders to the old place: drop the pin so it's found again.
  const moved = old.address.trim() !== v.address && v.latitude === old.latitude && v.longitude === old.longitude;
  await db.branch.update({ where: { id }, data: moved ? { ...data, latitude: null, longitude: null } : data });
  return { id };
}

/** Where Google puts a branch address (one billed lookup, cached), for the admin to confirm before saving. */
export async function findBranchOnMap(query: string) {
  const q = (query ?? "").trim();
  if (q.length < 8) throw new UserFacingError("Type the branch's full address first.");
  try {
    const found = await geocodeAddress(q, { city: businessFacts().city });
    return found.map((p) => ({ label: p.label, lat: p.lat, lng: p.lng }));
  } catch (err) {
    if (err instanceof AddressLookupError) throw new UserFacingError(err.kind === "not_found" ? err.message : "The map search isn't working right now. Save without a pin and it will be found later.");
    throw err;
  }
}
