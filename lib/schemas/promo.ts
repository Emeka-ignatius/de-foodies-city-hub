import { z } from "zod";
import { normalizeCode } from "../promo-terms";

const whole = (what: string) =>
  z.number({ message: `Enter ${what.toLowerCase()} as a number` }).int(`${what} must be a whole number`).min(1, `${what} must be at least 1`).max(1_000_000, `${what} is too big`);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a valid date")
  .refine((d) => !Number.isNaN(Date.parse(d)), "Choose a valid date")
  .nullable();

export const PromoInputSchema = z
  .object({
    code: z.string().transform((v, ctx) => {
      const code = normalizeCode(v);
      if (!code) ctx.addIssue({ code: "custom", message: "A code is 3 to 24 letters and numbers, e.g. JOLLOF10" });
      return code ?? "";
    }),
    /** For the admin only */
    note: z.string().trim().max(120, "Keep the note under 120 characters").optional(),
    discountType: z.enum(["PERCENT", "FIXED"]),
    value: whole("The discount"),
    maxDiscount: whole("The most it can take off").nullable(),
    minOrder: whole("The minimum order").nullable(),
    /** Lagos days, YYYY-MM-DD. Both ends are included. */
    startsOn: day,
    endsOn: day,
    maxUses: whole("The number of uses").nullable(),
    perCustomer: whole("Uses per customer").nullable(),
    firstOrderOnly: z.boolean(),
  })
  .refine((p) => p.discountType !== "PERCENT" || p.value <= 90, { message: "A percentage code can take off 90% at most" })
  .refine((p) => !p.startsOn || !p.endsOn || p.startsOn <= p.endsOn, { message: "The end date is before the start date" });
export type PromoInput = z.infer<typeof PromoInputSchema>;

export const ReferralSettingsSchema = z
  .object({
    enabled: z.boolean(),
    friendAmount: whole("The friend's discount"),
    rewardAmount: whole("The reward"),
    /** 0 = no minimum */
    minOrder: z.number({ message: "Enter the minimum order as a number" }).int("The minimum order must be a whole number").min(0, "The minimum order can't be negative").max(1_000_000, "The minimum order is too big"),
    rewardDays: z.number({ message: "Enter the number of days" }).int("Enter whole days").min(1, "The reward must last at least a day").max(365, "A reward can last a year at most"),
  })
  .refine((s) => s.minOrder === 0 || (s.friendAmount < s.minOrder && s.rewardAmount < s.minOrder), {
    message: "The minimum order must be more than the amounts you give away",
  });
export type ReferralSettingsInput = z.infer<typeof ReferralSettingsSchema>;
