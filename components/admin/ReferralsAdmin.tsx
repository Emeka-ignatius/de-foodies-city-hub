"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveReferralSettingsAction, setPromoActiveAction } from "@/actions/marketing";
import { unwrap, type ActionResult } from "@/lib/action-result";
import type { ReferralSettingsInput } from "@/lib/schemas/promo";
import type { referralReport } from "@/lib/referral-service";

const field = "mt-1 block h-10 w-full rounded-lg border border-neutral-700 bg-neutral-950 px-3 text-sm text-white focus:border-[#F29F05] focus:outline-none";
const card = "rounded-2xl border border-neutral-800 bg-neutral-900/60 p-6";
const naira = (n: number) => `₦${Math.round(n || 0).toLocaleString("en-NG")}`;

const FIELDS = [
  { key: "friendAmount", label: "Friend gets off first order (₦)" },
  { key: "rewardAmount", label: "Customer gets off next order (₦)" },
  { key: "minOrder", label: "Minimum food order for both (₦)" },
  { key: "rewardDays", label: "Days to use the reward" },
] as const;

export function ReferralsAdmin({ settings, report }: { settings: ReferralSettingsInput; report: Awaited<ReturnType<typeof referralReport>> }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [text, setText] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, String(settings[f.key])])) as Record<(typeof FIELDS)[number]["key"], string>);
  const [busy, setBusy] = useState(false);
  const n = (k: (typeof FIELDS)[number]["key"]) => (text[k].trim() === "" ? NaN : Number(text[k].replace(/[,₦\s]/g, "")));

  const run = async (call: () => Promise<ActionResult<unknown>>, done: string) => {
    setBusy(true);
    try {
      unwrap(await call());
      toast.success(done);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const numbers = [
    ["Friends who ordered", report.friendOrders],
    ["Food sales from friends", naira(report.friendSales)],
    ["Discounts given", naira(report.givenAway)],
    ["Rewards used", `${report.rewardsUsed} of ${report.rewardsGiven}`],
  ];

  return (
    <div className="space-y-6">
      <form
        className={card}
        onSubmit={(e) => {
          e.preventDefault();
          void run(
            () => saveReferralSettingsAction({ enabled, friendAmount: n("friendAmount"), rewardAmount: n("rewardAmount"), minOrder: n("minOrder"), rewardDays: n("rewardDays") }),
            enabled ? "Saved. Referrals are on" : "Saved. Referrals are off"
          );
        }}
      >
        <label className="flex items-center gap-3 text-sm font-bold text-white">
          <input type="checkbox" className="h-5 w-5" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Referrals are {enabled ? "on" : "off"}
        </label>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {FIELDS.map((f) => (
            <label key={f.key} className="text-xs text-neutral-400">
              {f.label}
              <input required inputMode="numeric" className={field} value={text[f.key]} onChange={(e) => setText((t) => ({ ...t, [f.key]: e.target.value }))} />
            </label>
          ))}
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-neutral-400">
          Each successful referral costs you {naira(n("friendAmount") + n("rewardAmount"))} if the reward is used. The reward is sent when the friend&apos;s order is delivered, so cancelled orders earn nothing. Customers see their code in My Orders and in the thank-you email.
        </p>
        <button type="submit" disabled={busy} className="mt-5 h-10 rounded-lg bg-[#F29F05] px-5 text-xs font-extrabold text-[#2A0505] hover:bg-[#D98C00] disabled:opacity-50">
          {busy ? "Saving…" : "Save"}
        </button>
      </form>

      <section className={card}>
        <h2 className="text-lg font-extrabold text-white">Results</h2>
        <dl className="mt-4 grid grid-cols-2 gap-6 lg:grid-cols-4">
          {numbers.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-neutral-500">{k}</dt>
              <dd className="mt-1 text-2xl font-black tabular-nums text-white">{v}</dd>
            </div>
          ))}
        </dl>
        {report.top.length > 0 && (
          <ul className="mt-6 divide-y divide-neutral-800 border-t border-neutral-800 text-sm">
            {report.top.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3">
                <span className="font-bold text-white">{t.code}</span>
                <span className="break-all text-neutral-400">{t.email}</span>
                <span className="ml-auto tabular-nums text-neutral-300">{t.friends} friend{t.friends === 1 ? "" : "s"}</span>
                <button type="button" disabled={busy} className="py-1 text-xs font-bold text-neutral-300 hover:underline" onClick={() => run(() => setPromoActiveAction(t.id, !t.isActive), t.isActive ? `${t.code} stopped` : `${t.code} is on again`)}>
                  {t.isActive ? "Stop this code" : "Turn back on"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
