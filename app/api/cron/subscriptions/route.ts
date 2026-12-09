import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { runSubscriptionBilling } from "../../../../lib/subscription-billing";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(req: NextRequest, secret: string) {
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Daily billing run. Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically. */
async function handle(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  // Same answer either way, so a scanner can't tell a missing secret from a wrong one. The real reason goes to the logs.
  if (!secret) {
    console.error("[cron/subscriptions] CRON_SECRET is not configured");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!authorized(req, secret)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const summary = await runSubscriptionBilling();
  return NextResponse.json(summary);
}

export { handle as GET, handle as POST };
